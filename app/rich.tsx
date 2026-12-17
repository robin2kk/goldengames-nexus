import Markdown from "react-markdown";
import gfm from "remark-gfm";

const site = "https://goldengamesnexus.com";
export function safeLink(raw: string) {
  if (!raw || /[\\\s\u0000-\u001F]/u.test(raw) || raw.startsWith("//"))
    return "";
  try {
    const u = new URL(raw, site);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password)
      return "";
    return u.origin === site ? raw : u.href;
  } catch {
    return "";
  }
}
export function LinkText({
  href,
  children,
  ugc = false,
}: {
  href: string;
  children: React.ReactNode;
  ugc?: boolean;
}) {
  const url = safeLink(href);
  if (!url) return <>{children}</>;
  const external = new URL(url, site).origin !== site;
  return (
    <a
      className="story-link"
      href={url}
      target={external ? "_blank" : undefined}
      rel={
        [external ? "noopener noreferrer" : "", ugc ? "ugc nofollow" : ""]
          .join(" ")
          .trim() || undefined
      }
    >
      {children}
    </a>
  );
}
export function Rich({ text, ugc = false }: { text: string; ugc?: boolean }) {
  // Only skip parsing for a single unambiguous plain paragraph.
  if (
    text.length > 0 && text.length <= 1024 && text.trim() === text &&
    /^[\p{L}\p{N}][\p{L}\p{N} ,.!?‘’“”'—–-]*$/u.test(text) &&
    !/www\.|^\d{1,9}\.(?: |$)/i.test(text)
  ) {
    return <div className="story-copy"><p>{text}</p></div>;
  }
  return (
    <div className="story-copy">
      <Markdown
        skipHtml
        remarkPlugins={[gfm]}
        urlTransform={safeLink}
        components={{
          a: ({ href, children }) => (
            <LinkText href={href || ""} ugc={ugc}>
              {children}
            </LinkText>
          ),
          img: ({ alt }) => <>{alt}</>,
          table: ({ children }) => (
            <div className="story-scroll">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {text}
      </Markdown>
    </div>
  );
}
