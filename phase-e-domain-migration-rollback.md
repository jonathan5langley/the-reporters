# The Reporters — domain cutover and rollback runbook

Prepared December 17, 2026 (America/Chicago). **Planning only. Do not execute DNS, production custom-domain or indexing changes without separate owner approval.** The correct registered domain is `thereporters.com` (TheReporters.com), not reporters.com. Continue using the existing Cloudflare Pages project `the-reporters` and its GitHub repository; do not replace either.

## Gate 0 — preflight and preservation
- Reconcile latest main SHA and production deployment ID; verify current production and preview are working. Make a unique backup branch from current main, create a fresh full-history Git mirror and verify its integrity, preserve a current complete site snapshot outside GitHub, and export a fresh registrar zone. Use the verified Phase A recovery bundle, DNS zone and Cloudflare evidence retained privately as baseline, not as proof of current configuration.
- Confirm access to GoDaddy, Cloudflare, GitHub, existing deploy settings, owner-controlled recovery/MFA, and mail provider. Reconcile the actual DNS zone with the prior inventory: eight records were observed on Dec 17, including three MX records. Preserve any subsequently added TXT, CAA, DKIM, SPF, DMARC, SRV, subdomains and any DNSSEC/DS changes. Verify current mail sending/receiving and confirm with owner/provider which records are required; never invent missing values.
- Record known-good production deployment and recovery branch; validate backup/restore on a preview, verify noindex on test host. Do not force push main, overwrite news snapshots or disable refresh jobs.
- Complete measured performance remediation/retest, editorial/rights and ownership review, tested security and stability gates. A successful test run alone is not authorization to launch.

## Gate 1 — stage DNS (separate owner approval)
- Verify current registrar and Cloudflare zone status. Apex Pages domains require Cloudflare-managed nameservers. Create or review correct Cloudflare zone with all existing necessary records reproduced and verified before altering nameservers. Do not copy provider-specific authoritative SOA/NS blindly. Preserve existing apex/web service until planned switch, mail and unrelated services. Match MX priorities; reconcile DNSSEC with actual DS records and provider instructions.
- Document original nameservers and zone in private recovery record. Confirm that Cloudflare supplies the exact new authoritative nameservers. After owner approval, switch at registrar, wait for propagation and check authoritative answers from independent resolvers. Confirm mail tests and unrelated service continuity. Do not proceed if anything differs unexpectedly.
- In existing Pages project, add custom domain through the Pages custom-domain workflow. Follow dashboard verification requirements; do not manually point to Pages before it is associated. Configure apex and www only with owner approval. Confirm valid TLS for both hosts; establish intended www-to-apex HTTPS redirect without loops. Do not transfer registrar ownership.

## Gate 2 — noindex soft launch
- Existing site remains available on pages.dev. Retain sitewide noindex header and explicit meta on all public routes; no new sitemap submission or SEO canonical switch yet.
- Compare candidate deployment SHA and routes: home lead and Big Story, ten category views, data center chart/range controls, Accountability promise search, six-entry pagination, comparison groups, Originals archive and samples, legal/contact pages. Check RSS and market data freshness, sources/images, workflow jobs, live deployment and mobile/desktop. Smoke test host redirects, 404s, TLS and noindex on BOTH hosts. Test actual email and correction intake.
- Monitor quietly; do not treat selected archive counts as scores; no routine texts or emails. Require seven consecutive stable days after material remediation with no unresolved major issue prior to recommendation for public indexing.

## Gate 3 — separate owner launch/index approval
- Confirm canonical host (recommended https://thereporters.com), URL map, production-only robots/indexing config, canonical tags and reviewed article allowlist. Preview/test must remain noindex or be separately approved for appropriate redirects/access control. Test host-specific policy before removing noindex; avoid shared headers inadvertently enabling pages.dev indexing.
- Generate and validate production sitemap using offline generator; publish it and use Search Console/Bing only after explicit approval. Ensure ownership and rights review, privacy, authorship disclosure and contact mailbox confirmed. Verify indexing rules and sitemap after deploy.

## Rollback triggers and execution
Unexpected DNS/MX/TLS/redirect failures, loss of homepage lead or feeds, breaking category/data views, indexing leakage, or incorrect deployment: stop work, hold indexing and publish no new editorial/data changes beyond safe refreshes.
- Code-only failure: preserve actual latest main and logs; owner approves precise rollback to verified previous successful *production* Pages deployment, or narrow fix/revert commit accounting for concurrent feed changes. Do not reset main/force push. Verify same live checks, noindex and feed freshness.
- DNS/host failure: owner approves reversion to exact verified pre-cutover zone/nameserver values; restore only affected DNS records, preserve mail and security dependencies, check resolution and SSL. Propagation is not instantaneous. Keep Pages test URL operational. Avoid destructive deletion of the Pages project or registrar zone. Never assume an old DNS snapshot is current.
- Indexing leak: restore noindex on affected host immediately through approved narrow configuration, verify HTTP response headers + meta, stop submissions, use appropriate Search Console controls after owner approval. 
- After rollback: verify user-visible pages, actual data updates, latest main and corresponding Cloudflare deploy. Record timestamp, reason, checks and any remaining issues. Resume only after owner approval.

Official references: [Cloudflare Pages custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/), [Pages rollbacks](https://developers.cloudflare.com/pages/configuration/rollbacks/), [Google site migration](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes).

No DNS or indexing changes were made by preparing this document.
