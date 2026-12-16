"use client";
import { useRef, useState, useEffect } from "react";
import { MAX, PART, valid } from "../limits";
const path = "/api/admin/transfers?action=";
async function send(action: string, body?: string, signal?: AbortSignal) {
  const r = await fetch(path + action, {
    method: "POST",
    body,
    signal,
    headers: { "Content-Type": "application/json" },
  });
  const data = (await r.json()) as {
    error: string;
    id: string;
    warning: string;
  };
  if (!r.ok || data.error) throw Error(data.error || "Transfer failed");
  return data;
}
function part(
  id: string,
  n: number,
  blob: Blob,
  signal: AbortSignal,
  progress: (sent: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", path + "part&id=" + id + "&n=" + n);
    const abort = () => xhr.abort();
    signal.addEventListener("abort", abort, { once: true });
    xhr.onloadend = () => signal.removeEventListener("abort", abort);
    xhr.timeout = 240000;
    xhr.upload.onprogress = (e) => progress(e.loaded);
    xhr.onerror =
      xhr.onabort =
      xhr.ontimeout =
        () => reject(Error("Transfer interrupted"));
    xhr.responseType = "json";
    xhr.onload = () =>
      xhr.status === 200 && xhr.response?.ok
        ? resolve()
        : reject(Error(xhr.response?.error || "Part failed"));
    xhr.send(blob);
  });
}
export function Uploader({ current }: { current?: string | null }) {
  const [file, choose] = useState<File>(),
    [status, set] = useState(""),
    [message, note] = useState(""),
    [token, ready] = useState(""),
    [sent, update] = useState(0),
    [warning, warn] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function run(f: File) {
    if (active.current) return;
    choose(f);
    ready("");
    update(0);
    note("");
    warn("");
    if (!valid(f.name, f.size, f.type)) {
      set("Failed");
      note(
        "Check extension, MIME type, filename and size. Use letters, numbers, spaces, dots, parentheses, hyphens or underscores.",
      );
      return;
    }
    const c = new AbortController();
    active.current = c;
    let id = "";
    try {
      set("Preparing");
      const result = await send(
        "start",
        JSON.stringify({ name: f.name, size: f.size, type: f.type }),
      );
      id = result.id;
      warn(result.warning);
      c.signal.throwIfAborted();
      set("Uploading");
      const t = performance.now();
      for (let i = 0; i < f.size; i += PART) {
        for (let attempt = 0; ; attempt++) {
          c.signal.throwIfAborted();
          try {
            await part(
              id,
              1 + i / PART,
              f.slice(i, i + PART),
              c.signal,
              (loaded) => {
                const bytes = i + loaded,
                  rate = (bytes * 1000) / Math.max(1, performance.now() - t);
                update(bytes);
                note(
                  (rate / 1048576).toFixed(2) +
                    " MiB/s · " +
                    Math.ceil((f.size - bytes) / Math.max(1, rate)) +
                    "s remaining",
                );
              },
            );
            break;
          } catch (e) {
            if (attempt === 2 || c.signal.aborted) throw e;
            await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
          }
        }
        update(Math.min(i + PART, f.size));
      }
      c.signal.throwIfAborted();
      set("Processing");
      note("");
      await send("finish&id=" + id);
      ready(id);
      set("Completed");
      note("Save the article within one hour to attach this file.");
    } catch (e) {
      if (id)
        await send("cancel&id=" + id).catch(() =>
          warn(
            "Cleanup pending. Expired sessions are checked on the next upload.",
          ),
        );
      set(c.signal.aborted ? "Cancelled" : "Failed");
      note(
        c.signal.aborted ? "" : e instanceof Error ? e.message : "Try again",
      );
    } finally {
      active.current = null;
    }
  }
  const busy = ["Preparing", "Uploading", "Processing"].includes(status);
  return (
    <section
      className="studio"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!busy && !token && e.dataTransfer.files[0])
          void run(e.dataTransfer.files[0]);
      }}
    >
      <b>Download file · up to {MAX / 1048576} MiB</b>
      {current && <p>Current attachment: {current}</p>}
      <label className="file-drop">
        Drop an authorized file or Browse Files
        <input
          type="file"
          disabled={busy || !!token}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void run(f);
            e.target.value = "";
          }}
        />
      </label>
      <input type="hidden" name="transfer" value={token} />
      {file && (
        <>
          <p>
            {file.name} · {(file.size / 1048576).toFixed(2)} MiB ·{" "}
            {file.type || "binary"}
          </p>
          <progress max={file.size || 1} value={sent} />{" "}
          {Math.floor((sent * 100) / (file.size || 1))}%
          <p role="status">
            {status} {message}
          </p>
          <b>{warning}</b>
          {!token && (
            <input
              aria-label="Resolve upload before publishing"
              required
              value=""
              onChange={() => {}}
              style={{ width: 1, height: 1 }}
              onInvalid={(e) =>
                e.currentTarget.setCustomValidity(
                  "Complete or clear the upload first",
                )
              }
            />
          )}
          <div className="tools">
            {busy ? (
              <button
                type="button"
                disabled={status === "Processing"}
                onClick={() => active.current?.abort()}
              >
                Cancel
              </button>
            ) : (
              <>
                {!token && (
                  <button type="button" onClick={() => run(file)}>
                    Retry
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    if (token) {
                      try {
                        await send("cancel&id=" + token);
                      } catch {
                        return note(
                          "Unable to discard transfer. Reload to check.",
                        );
                      }
                    }
                    choose(undefined);
                    ready("");
                    set("");
                  }}
                >
                  Clear
                </button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
