# D2 — Initial security hardening (2026-12-17)

- Static Cloudflare Pages headers: retain X-Robots-Tag noindex,nofollow; add nosniff, strict-origin-when-cross-origin, same-origin framing, and disable camera/microphone/geolocation. No new tracking, authentication or access-control changes.
- Validate news-feed link and image schemes when rendering both initial and refreshed snapshots. Reject credentials, control/space characters, non-HTTP(S) and malformed URLs; keep source records and show unavailable link/fallback image where applicable. No configured publisher or story records altered. Current snapshot has 1,596 articles and preliminary scheme validation found no invalid link or image URLs.
- Strict CSP requires inventory of inline scripts, styles, remote images, font hosts and chart rendering; do not enforce a policy before compatibility testing. Review source-side fetch redirects, network restrictions and resource bounds, dependencies, Git history secrets and bot permission scopes separately; this is not a full penetration test or vulnerability certification.
- Cloudflare Pages custom headers documentation: https://developers.cloudflare.com/pages/configuration/headers/
