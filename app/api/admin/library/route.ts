import { env } from "cloudflare:workers";
import { assertSameOrigin, requireAdmin } from "../content-utils";
import { valid } from "../../../limits";
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
type Entry = {
  id: number;
  name: string;
  key: string;
  title: string;
  status: string;
  description: string | null;
};
export async function POST(req: Request) {
  const origin = assertSameOrigin(req);
  if (origin) return origin;
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const b = env.BUCKET,
    db = env.DB;
  if (!b || !db) return json({ error: "Storage unavailable" }, 503);
  if (Number(req.headers.get("content-length") || Infinity) > 4096)
    return json({ error: "Invalid request" }, 400);
  try {
    const { action, id, name, description, key } = (await req.json()) as Record<
      string,
      string
    >;
    const query =
      "SELECT id,title,status,download_key AS key,download_name AS name,description FROM posts LEFT JOIN file_notes ON posts.download_key=file_notes.object_key WHERE download_key IS NOT NULL";
    if (action === "list") {
      const rows = (await db.prepare(query).all<Entry>()).results;
      let cursor: string | undefined,
        used = 0;
      const files = [];
      for (let page = 0; page < 20; page++) {
        const list: R2Objects = await b.list({ cursor, limit: 1000 });
        for (const item of list.objects) {
          used += item.size;
          if (!item.key.startsWith("downloads/")) continue;
          const linked = rows.filter((r) => r.key === item.key);
          files.push({
            key: item.key,
            size: item.size,
            date: item.uploaded,
            name: item.key.slice(10),
            status: "Unlinked or pending",
            ...(linked[0] as Entry | undefined),
            references: linked.length,
          });
        }
        if (!list.truncated) return json({ files, used });
        cursor = list.cursor;
      }
      return json({ error: "Inventory too large for a single review" }, 409);
    }
    const row = await db
      .prepare(query + " AND id=? AND download_key=?")
      .bind(id, key)
      .first<Entry>();
    if (!row)
      return json({ error: "Attachment changed. Refresh and retry." }, 409);
    if (
      action === "edit" &&
      valid(name, 1, "") &&
      name.split(".").pop()?.toLowerCase() ===
        row.name.split(".").pop()?.toLowerCase() &&
      typeof description === "string" &&
      description.length <= 500
    ) {
      await db.batch([
        db
          .prepare(
            "UPDATE posts SET download_name=? WHERE id=? AND download_key=?",
          )
          .bind(name, id, key),
        db
          .prepare("INSERT OR REPLACE INTO file_notes VALUES(?,?)")
          .bind(key, description),
      ]);
    } else if (action === "delete" && name === row.name) {
      const detached = await db
        .prepare(
          "UPDATE posts SET download_name=NULL,download_key=NULL,download_type=NULL,download_size=NULL WHERE id=? AND download_key=? AND download_name=? AND (SELECT COUNT(*) FROM posts WHERE download_key=?)=1",
        )
        .bind(id, key, name, key)
        .run();
      if (!detached.meta.changes)
        return json(
          { error: "Shared or changed attachment. Deletion blocked." },
          409,
        );
      await b.delete(key);
      await db
        .prepare("DELETE FROM file_notes WHERE object_key=?")
        .bind(key)
        .run();
    } else
      return json(
        { error: "Check filename, original extension and description." },
        400,
      );
    console.info("library change", action, id);
    return json({ ok: true });
  } catch {
    return json(
      { error: "Cannot access inventory. Refresh and check migration 0005." },
      503,
    );
  }
}
