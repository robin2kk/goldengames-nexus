"use client";
import { useRef, useState } from "react";
import { Rich, safeLink } from "../rich";
const actions = [
  "Bold",
  "Italic",
  "Strike",
  "Heading",
  "Insert Link",
  "Remove Link",
  "Bullet List",
  "Numbered List",
  "Quote",
  "Code",
  "Table",
  "Horizontal Divider",
];
export function Editor({ initial = "" }: { initial?: string }) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [preview, toggle] = useState(false);
  const [history, set] = useState({ list: [initial], i: 0 });
  const value = history.list[history.i];
  function change(next: string) {
    const list = [...history.list.slice(0, history.i + 1), next].slice(-100);
    set({ list, i: list.length - 1 });
  }
  function apply(action: string) {
    const el = input.current!;
    let a = el.selectionStart,
      b = el.selectionEnd;
    const s = value.slice(a, b);
    const tick = String.fromCharCode(96);
    const marks: Record<string, string> = {
      Bold: "**",
      Italic: "*",
      Strike: "~~",
      Code: s.includes("\n") ? tick.repeat(3) + "\n" : tick,
    };
    const m = marks[action];
    let out = "";
    if (m) out = m + (s || "text") + [...m].reverse().join("");
    else if (action === "Insert Link") {
      const url = prompt("Link URL", "https://")?.trim();
      if (!url) return;
      if (!safeLink(url) || !/^(https?:\/\/|\/|#)/i.test(url))
        return alert("Enter a valid web or internal link.");
      out = "[" + (s || "Link") + "](<" + url.replaceAll(">", "%3E") + ">)";
    } else if (action === "Remove Link") {
      const match = Array.from(
        value.matchAll(/\[([^\]]+)\]\((?:<[^>]+>|[^)]*)\)/g),
      ).find((x) => x.index! <= a && x.index! + x[0].length >= b);
      if (!match) return alert("Place the cursor inside a Markdown link.");
      a = match.index!;
      b = a + match[0].length;
      out = match[1];
    } else if (action === "Table")
      out = "\n\n| Column | Value |\n| --- | --- |\n| Item | Detail |\n\n";
    else if (action === "Horizontal Divider") out = "\n\n---\n\n";
    else
      out =
        (a && value[a - 1] !== "\n" ? "\n" : "") +
        (s || "Text")
          .split("\n")
          .map(
            (line, i) =>
              (action === "Heading"
                ? "## "
                : action === "Quote"
                  ? "> "
                  : action === "Bullet List"
                    ? "- "
                    : i + 1 + ". ") + line,
          )
          .join("\n");
    const next = value.slice(0, a) + out + value.slice(b);
    if (next.length > 20000) return alert("Article exceeds 20,000 characters.");
    change(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a, a + out.length);
    });
  }
  return (
    <section className="studio">
      <label htmlFor="story">Full article</label>
      <div className="tools">
        {["Write", "Preview"].map((x, i) => (
          <button
            type="button"
            key={x}
            aria-pressed={preview === !!i}
            onClick={() => toggle(!!i)}
          >
            {x}
          </button>
        ))}
        {!preview && (
          <>
            {actions.map((x) => (
              <button type="button" key={x} onClick={() => apply(x)}>
                {x}
              </button>
            ))}
            {[-1, 1].map((d) => (
              <button
                type="button"
                key={d}
                disabled={history.list[history.i + d] === undefined}
                onClick={() => set({ ...history, i: history.i + d })}
              >
                {d < 0 ? "Undo" : "Redo"}
              </button>
            ))}
          </>
        )}
      </div>
      {preview && (
        <div className="article-body">
          <Rich text={value} />
        </div>
      )}
      <textarea
        id="story"
        style={{ display: preview ? "none" : "block" }}
        name="body"
        ref={input}
        required={!preview}
        rows={12}
        maxLength={20000}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </section>
  );
}
