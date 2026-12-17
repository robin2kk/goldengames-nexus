"use client";
import { useState } from "react";
import { WARN, HIGH, STOP } from "../limits";
type Item = {
  name: string;
  title: string;
  id: number;
  key: string;
  size: number;
  date: string;
  description: string;
  status: string;
  references: number;
};
export function Files() {
  const [files, set] = useState<Item[]>([]),
    [used, total] = useState<number>(),
    [search, filter] = useState(""),
    [msg, note] = useState(""),
    [busy, lock] = useState(false);
  async function run(action: string, item?: Item) {
    let name = item?.name,
      description = item?.description;
    if (action === "edit") {
      name =
        prompt("Visible filename including original extension", name) || "";
      if (!name) return;
      const value = prompt("Description for administrators", description || "");
      if (value === null) return;
      description = value;
    }
    if (
      action === "delete" &&
      !confirm(
        "Permanently delete " +
          name +
          " from R2 and remove the attachment from “" +
          item?.title +
          "”? Links to this download will stop working.",
      )
    )
      return;
    lock(true);
    note("");
    try {
      const request = async (op: string) => {
        const res = await fetch("/api/admin/library", {
          method: "POST",
          body: JSON.stringify({
            action: op,
            key: item?.key,
            id: item?.id,
            name,
            description,
          }),
        });
        const data = (await res.json()) as {
          error: string;
          files: Item[];
          used: number;
        };
        if (!res.ok) throw Error(data.error);
        return data;
      };
      if (action !== "list") await request(action);
      const data = await request("list");
      set(data.files);
      total(data.used);
    } catch (e) {
      note(e instanceof Error ? e.message : "Unable to read storage");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="studio">
      <div className="tools">
        <button disabled={busy} onClick={() => run("list")}>
          {busy ? "Loading…" : "Refresh files"}
        </button>
        <input
          placeholder="Search downloads"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
      </div>
      <p role="status">{msg}</p>
      {used !== undefined && (
        <p>
          Bucket objects · {(used / 1e9).toFixed(3)} GB{" "}
          {used >= STOP
            ? "· Uploads suspended"
            : used >= HIGH
              ? "· High usage"
              : used >= WARN
                ? "· Storage warning"
                : ""}
        </p>
      )}
      {files
        .filter((f) =>
          [f.name, f.description, f.title]
            .join(" ")
            .toLowerCase()
            .includes(search.toLowerCase()),
        )
        .map((f) => (
          <article key={f.key}>
            <b>{f.name}</b> · {(f.size / 1048576).toFixed(2)} MiB ·{" "}
            {new Date(f.date).toLocaleString()} · {f.status}
            <p>
              {f.title} {f.description}
            </p>
            <div className="tools">
              {f.status === "published" && (
                <>
                  <a href={"/api/files/" + f.id}>Download</a>
                  <button
                    onClick={() =>
                      navigator.clipboard
                        .writeText(location.origin + "/api/files/" + f.id)
                        .then(
                          () => note("Copied"),
                          () => note("Clipboard unavailable"),
                        )
                    }
                  >
                    Copy link
                  </button>
                </>
              )}
              {f.references === 1 && (
                <>
                  <button disabled={busy} onClick={() => run("edit", f)}>
                    Edit
                  </button>
                  <button disabled={busy} onClick={() => run("delete", f)}>
                    Delete
                  </button>
                </>
              )}
            </div>
          </article>
        ))}
    </div>
  );
}
