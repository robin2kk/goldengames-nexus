# GoldenGames Nexus

## 1.1.0 · review build · 2026-12-16

- Render existing Markdown and web addresses in articles, summaries, downloads and community posts, including replies. Preserve original D1 text.
- Add Write and Preview, selection formatting, tables, code, links and undo/redo.
- Stream downloads in 8 MiB parts with D1 ownership and expiry, explicit cancellation, retry, size checks and storage thresholds.
- Add download inventory, private notes, visible filename editing, links and guarded removal.
- Add manual aggregate reports, UTC comparisons and CSV export behind administrative authentication. Verified read-only reports on preview.
- Add migration 0005, tests, review screenshots and recovery notes.
- Require both Turnstile keys outside local development. Cover community moderation, upload ownership and expiry in Miniflare.
- Reuse the feed date formatter and skip Markdown parsing for simple single paragraphs. Verify links, lists and blocked markup.
- Revalidate published image requests with single R2 ETags. Matching requests receive 304 without an image body.
