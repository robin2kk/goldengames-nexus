# GoldenGames Nexus 1.1.0 · release review

**Draft only.** GitHub base and backup point to e7d69fc494ec9b734d12bfb67840c930bdc71470. The owner's screenshot shows Cloudflare version ea23d60f taking 100% of traffic from main. Its title matches a single commit in the 26-entry history and the live homepage includes the corresponding filters. The Cloudflare build source SHA was not visible. Verify the Build link before release. Branch creation queued automatic Workers Builds. Do not promote a preview or test writes against shared production bindings.

## Implementation and safeguards

The former article component split the body at newlines and wrapped strings in paragraphs. React safely escaped all markup, including intended Markdown. React Markdown and remark-gfm now produce elements directly. No stored bodies were rewritten. Links use HTTP(S) or relative navigation. External links open separately with noopener and noreferrer. Community links add ugc and nofollow. Raw HTML, embedded remote images and credential-bearing URLs are disabled. Home feed summaries are memoized.

The old publisher submitted a single FormData payload. Its server helper rejected downloads above 25 × 1024² bytes, independently of the static asset ceiling. The existing R2 binding accepts multipart transfers. The new publisher submits a one-use transfer identifier with the article. Image forms retain an 8 MiB limit and a 10 MiB request ceiling. Download routes still require a published D1 record and stream attachments with nosniff.

A unique D1 index serializes active file transfers. Start checks R2 list pages, plus outstanding abort reservations and cover headroom. Parts are ordered and checked against expected lengths. R2 receives a stream. D1 stores ETags, the authenticated owner, a short write lease and expiry. Completion checks R2 size before a one-use claim. An expired session is cleaned on subsequent starts, up to five per attempt. No cron was added. Existing R2 lifecycle rules remain unchanged. Unclaimed completed objects may remain until another start. Abandoned multipart data outside this workflow is invisible to list. A crash between R2 and D1 operations can require manual reconciliation. Claimed session rows remain in D1. Replacement preserves the previous object unless removal was explicitly requested. Unlinked objects and shared keys have restricted controls. Library reference checks cover direct post associations, not arbitrary links embedded in prose. Notes are administrative. Deletion is irreversible and D1/R2 operations cannot be atomic.

The allowlist covers the requested formats plus several archive and homebrew types. Unsupported filenames and unknown MIME combinations fail closed. The former denylist accepted additional arbitrary extensions. Inventory those before release. Extension and browser MIME checks cannot establish provenance, copyright, binary safety or file signatures. Only publish approved files. No malware scanner was installed. No R2 secrets, CORS changes, new services, DNS changes, security rule changes or plan changes are included.

## Consumption and limitations

A 500 MiB file uses 63 part POSTs plus start, finish and the article save. Expect about 65 multipart Class A operations plus list pages, D1 state reads/writes and any retries. Download GETs add Class B usage. Each storage check lists at most 20 pages and fails closed if incomplete. The 7/8/9 decimal GB guardrails are in app/limits.ts. They are estimates, not billing caps. Incomplete parts outside the app, concurrent covers, external writers, retries, GB-month rounding and other account usage matter. Review account totals including the Standard free allowances of 10 GB-month, 1 million Class A and 10 million Class B operations per month. No paid feature was requested. Local tests do not measure production CPU, billing or memory. Browser and Worker bundle size and server parsing cost increase with Markdown, especially long feeds. Profile the free CPU budget before release.

## Analytics and privacy approval

Cloudflare Web Analytics was already active. Read-only analytics access was configured separately and verified through authenticated preview reports, including browser and OS dimensions. Keep credentials in private Worker bindings. Never commit secrets or send them in chat.

Each manual refresh sends at most one provider query. Comparison uses a second alias in that query. A five-second per-isolate cooldown is best effort, not a distributed rate limit. No per-visitor writes or background queries. RUM uses rumPageloadEventsAdaptiveGroups. HTTP reports use httpRequestsAdaptiveGroups, filtered to the canonical host. Confirm schema fields, date limits and scopes on the actual plan before enabling. The API returns an error when unavailable. The top 100 groups are filtered to published content, so totals can be partial. Referrer domains are grouped and missing sources remain ambiguous. Successful download HTTP GETs exclude partial responses but can include retries. They cannot prove completion. Performance currently reports zone requests only. No reliable unique users, bounce, duration, return status, Web Vitals, Worker CPU, cache rate or completed download counts are asserted. Geographic distribution uses a table. No map or automatic cross-period backfill.

Proposed privacy addition for owner review only, if enabled: “We use Cloudflare Web Analytics to review aggregated page views, visits, referral sources and device categories. We also review aggregate HTTP activity for performance and download requests. We do not use these reports to identify individual readers.” The public policy is unchanged.

## Verification on isolated data

- Build, TypeScript and ESLint passed. Vinext warns that some routes cannot be statically classified. Local D1 applied migrations 0000 through 0005. The final adjustment to the active-state index was exercised with fresh Miniflare databases.
- Miniflare streamed 5, 25, 26, 50, 100, 250 and 500 MiB, verified SHA-256 after download, retried a rejected short part, replayed a duplicate and cleaned test objects. Also tested cancellation, incomplete finish, origin, path traversal, extension, oversize, concurrent start and unauthenticated access.
- Access tests verified rejection of identity headers without JWTs on two simulated hostnames for all three new APIs. Invalid reports and dates were rejected. Missing configuration returned 503 with no-store.
- Chromium tested a local article 48 fixture with headings, links, table and unsafe markup. A new local post with a 5 MiB file returned 201. Preview, undo/redo, inventory search, file rename, notes, download and explicit removal were exercised. At 390 px the homepage, article, community, downloads, admin, moderation, privacy and terms pages returned 200 without horizontal overflow. An absent article returned 404.
- Verified article 48 and authenticated analytics on preview. Temporary Access destinations were removed. The production release remains pending.
- Run `node tests/community.mjs` for isolated D1 session revocation, registration, login, moderation, official replies, origin checks and anonymous denial. Siteverify responses are simulated locally. Missing, partial or invalid production verification configuration blocks authentication. Only explicit local development permits both keys to be absent.
- Transfer coverage includes wrong-owner denial and cleanup of an expired multipart session on the next upload.
- Local Wrangler benchmark with 42 synthetic published articles, warmed routes and four concurrent clients returned HTTP 200 for all 100 requests split evenly across /, /news/1, /downloads and /community. Median 58.1 ms, p95 86.1 ms. These wall times do not measure Workers CPU or real user latency.
- Still pending are a live Turnstile challenge on an isolated host, slow network recovery under sustained load, exhaustive format coverage, reconciliation against live provider totals and production quota review.

[Mobile article](review/article.png) · [Write](review/write.png) · [Preview](review/editor.png) · [Files](review/files.png) · [Disconnected analytics](review/dashboard.png)

## Release and rollback

1. Keep the draft unmerged. Confirm the production build SHA, isolated preview bindings, access controls, free quota and owner approval. Back up D1 and inventory R2 before any migration. A Git branch protects code only.
2. Migration 0005 was applied separately with authorization. Verify schema and migration history before release. Do not repeat it on the existing database. Use the main Workers Builds workflow only after explicit release approval.
3. Smoke-test anonymous denials, article views, admin, downloads and resource usage. If necessary, roll back to the recorded previous Worker version through Cloudflare after authorization. Revert the release in GitHub by reviewed PR, without force-pushing main. Leave additive tables and all existing objects intact. Review pending transfers before cleanup. Code rollback cannot recover deleted files.

References: [R2 multipart](https://developers.cloudflare.com/r2/objects/upload-objects/), [R2 pricing](https://developers.cloudflare.com/r2/pricing/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Web Analytics](https://developers.cloudflare.com/web-analytics/), [GraphQL](https://developers.cloudflare.com/analytics/graphql-api/).

## Export and storage checks

The dashboard and CSV share a report calculation. A local run of 12 fixtures covered day, week and month boundaries in UTC, filters, sources, downloads, comparisons and totals. Python CSV parsing independently checked all 19 columns, totals, multiline Unicode titles, quotes and formula escaping. This verifies the exported data before browser download. It does not establish provider accuracy.

Miniflare checked projected totals just below 7 GB, at 7 and 8 GB, just below 9 GB and at 9 GB with an existing object, a synthetic temporary reservation, the incoming byte and the 8 MiB margin. No large live reservation was made. The thresholds apply to this bucket and do not cap account-wide billing.

## CPU and image review · December 16, 2026

Cloudflare showed 11 CPU limit outcomes on the existing ea23d60f version over a 24-hour window, with about 2,240 invocations, 0.49% errors and CPU p99 of 124 ms. A matching image request appeared in logs. The available paths do not establish a single root cause. Log messages can repeat per invocation.

A local production React static render benchmark used 30 news cards with five warm-ups and 25 measured renders per case. Median process CPU in milliseconds was 9.84 → 0.99 for simple paragraphs, 9.17 → 5.43 for six Markdown cards mixed with 24 simple ones and 9.64 → 10.68 for all Markdown. HTML hashes matched for each before/after pair. These are single-machine samples, not Worker timings. The all-Markdown sample showed no speed benefit. The optimization adds no persistent post cache. Images still stream from R2 after the published-state check. A matching simple ETag avoids retransmission, but still requires a Worker request, a D1 lookup and an R2 operation. No measured production memory reduction is claimed.

The preview shares live resources. Do not use real registration, upload or moderation mutations for verification. Real challenge completion requires a separate isolated hostname with valid keys and isolated storage. Check CPU outcomes, plan headroom and aggregate reports again before any separately authorized rollout.
