import { env } from "cloudflare:workers";
import { assertSameOrigin, requireAdmin, storageUsage } from "../content-utils";
import { valid, partLength, STOP, HIGH, WARN } from "../../../limits";
type Row = {
  id: string;
  owner: string;
  name: string;
  size: number;
  object_key: string;
  upload: string;
  parts: string;
  state: string;
  expires: number;
  busy: number;
};
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (error: string, status = 400) => json({ error }, status);
export async function POST(req: Request) {
  const origin = assertSameOrigin(req);
  if (origin) return origin;
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const db = env.DB,
    b = env.BUCKET;
  if (!db || !b) return fail("Storage unavailable", 503);
  const q = new URL(req.url).searchParams,
    action = q.get("action"),
    id = q.get("id") || "";
  const now = Date.now(),
    until = now + 3600000;
  const sql = (s: string, ...v: (string | number)[]) =>
    db.prepare(s).bind(...v);
  async function abort(row: Row) {
    if (row.upload) {
      const obj = await b!.head(row.object_key);
      if (obj) {
        if (
          await sql(
            "SELECT id FROM posts WHERE download_key=?",
            row.object_key,
          ).first()
        )
          return;
        await b!.delete(row.object_key);
      } else await b!.resumeMultipartUpload(row.object_key, row.upload).abort();
    }
    await sql("DELETE FROM transfers WHERE id=?", row.id).run();
  }
  try {
    if (action === "start") {
      if (Number(req.headers.get("content-length") || Infinity) > 2048)
        return fail("Invalid metadata");
      const { name, size, type } = (await req.json()) as {
        name: string;
        size: number;
        type: string;
      };
      if (!valid(name, size, type))
        return fail("Unsupported filename, size or content type.");
      const old = await sql(
        "UPDATE transfers SET state='aborting',busy=? WHERE id IN (SELECT id FROM transfers WHERE expires<? AND busy<? AND state!='claimed' LIMIT 5) RETURNING *",
        now + 120000,
        now,
        now,
      ).all<Row>();
      for (const row of old.results) await abort(row);
      const key = "downloads/" + crypto.randomUUID() + "-" + name,
        token = crypto.randomUUID();
      const lock = await sql(
        "INSERT OR IGNORE INTO transfers(id,owner,name,size,object_key,state,expires) VALUES(?,?,?,?,?,'opening',?)",
        token,
        user.userId,
        name,
        size,
        key,
        now + 300000,
      ).run();
      if (!lock.meta.changes)
        return fail("Another upload is active. Try again later.", 409);
      try {
        const pending = await sql(
          "SELECT COALESCE(SUM(size),0) AS bytes FROM transfers WHERE state='aborting'",
        ).first<number>("bytes");
        const used = (await storageUsage(b)) + Number(pending);
        const total = used + size + 8388608;
        if (total >= STOP) {
          await sql("DELETE FROM transfers WHERE id=?", token).run();
          return fail("Storage safety limit reached.", 409);
        }
        const upload = await b.createMultipartUpload(key, {
          httpMetadata: {
            contentType: "application/octet-stream",
            contentDisposition: "attachment",
          },
        });
        await sql(
          "UPDATE transfers SET upload=?,state='active',expires=? WHERE id=?",
          upload.uploadId,
          until,
          token,
        ).run();
        console.info("transfer started", token, size);
        return json({
          id: token,
          warning:
            total >= HIGH
              ? "Storage above 8 GB"
              : total >= WARN
                ? "Storage above 7 GB"
                : "",
        });
      } catch (e) {
        await sql(
          "DELETE FROM transfers WHERE id=? AND state='opening'",
          token,
        ).run();
        throw e;
      }
    }
    const row = await sql(
      "SELECT * FROM transfers WHERE id=? AND owner=? AND expires>?",
      id,
      user.userId,
      now,
    ).first<Row>();
    if (!row || !row.upload) return fail("Missing or expired upload", 404);
    if (action === "cancel") {
      const cancel = await sql(
        "UPDATE transfers SET state='aborting',busy=?,expires=? WHERE id=? AND state IN ('active','ready')",
        now + 120000,
        now,
        id,
      ).run();
      if (!cancel.meta.changes) return fail("Transfer is being finalized", 409);
      await abort(row);
      console.info("transfer cancelled", id);
      return json({ ok: true });
    }
    if (action === "finish" && row.state === "ready") return json({ ok: true });
    if (row.state !== "active") return fail("Transfer is not active", 409);
    const parts = JSON.parse(row.parts) as R2UploadedPart[];
    const upload = b.resumeMultipartUpload(row.object_key, row.upload);
    if (action === "part") {
      const n = Number(q.get("n")),
        length = partLength(row.size, n);
      if (
        !Number.isSafeInteger(n) ||
        n < 1 ||
        length <= 0 ||
        !req.body ||
        Number(req.headers.get("content-length")) !== length
      )
        return fail("Invalid part length or number");
      if (n <= parts.length) {
        await req.body.pipeTo(new WritableStream());
        return json({ ok: true });
      }
      if (n !== parts.length + 1) return fail("Unexpected part", 409);
      const lease = now + 240000;
      const lock = await sql(
        "UPDATE transfers SET busy=? WHERE id=? AND state='active' AND parts=? AND busy<?",
        lease,
        id,
        row.parts,
        now,
      ).run();
      if (!lock.meta.changes) return fail("Part in progress", 409);
      try {
        const part = await upload.uploadPart(n, req.body);
        const saved = await sql(
          "UPDATE transfers SET parts=?,expires=?,busy=0 WHERE id=? AND busy=? AND state='active'",
          JSON.stringify([...parts, part]),
          until,
          id,
          lease,
        ).run();
        return saved.meta.changes
          ? json({ ok: true })
          : fail("Transfer interrupted", 409);
      } catch (e) {
        await sql(
          "UPDATE transfers SET busy=0 WHERE id=? AND busy=?",
          id,
          lease,
        ).run();
        throw e;
      }
    }
    if (
      action !== "finish" ||
      !parts.length ||
      partLength(row.size, parts.length + 1) > 0
    )
      return fail("Missing parts");
    const lock = await sql(
      "UPDATE transfers SET state='finishing' WHERE id=? AND state='active' AND busy=0",
      id,
    ).run();
    if (!lock.meta.changes) return fail("Already processing", 409);
    const obj = await upload.complete(parts);
    if (obj.size !== row.size) {
      await abort(row);
      return fail("Final size mismatch");
    }
    await sql(
      "UPDATE transfers SET state='ready',expires=? WHERE id=?",
      until,
      id,
    ).run();
    console.info("transfer complete", id, obj.size);
    return json({ ok: true });
  } catch {
    console.error("transfer failed", id.slice(0, 36));
    return fail("Transfer failed. Retry or check storage configuration.", 503);
  }
}
