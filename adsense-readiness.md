# AdSense preparation update — December 30, 2026 (Central time)

**Application is not yet recommended.** Preparation approved; paid ads, account submission, production indexing and rights clearance are not represented as approved.

## Current verified evidence

- Repository snapshot: 35697e67e0bdbfceda7e81ee08224ace9c809138; backup branch: backup/adsense-preparation-2026-12-30-35697e67, verified at the same commit.
- Public custom domain https://thereporters.com/ loaded the homepage, headline feed, Originals rail, Data Center and Accountability links in Chromium. The live homepage still declares noindex,nofollow and has no canonical link. No AdSense script was observed in its DOM. Repository _headers also applies noindex globally.
- 60 distinct archived editorial article files (excluding archive and features landing pages); all 60 are linked from the archive and include the editorial standards link and noindex metadata. 39 have approximately 800+ words and 12 under 400 based on article/main text including headings, labels and sources; this is an editorial review heuristic, not a Google threshold. Longer does not mean verified or compliant.
- Three pages with no external HTTP(S) link in article/main: congressional-stock-trading-privilege.html, full-time-work-affordability.html, rural-emergency-hospitals.html. This is a link-presence check, not a finding that the claims are false.
- 12 have no Article/NewsArticle schema; 25 lack an inline image in article/main (not necessarily missing archive thumbnails); 35 still contain test-host metadata image URLs. Human sitemap approval list remains empty.
- 10 standalone category routes and the offline sitemap generator exist. No published production sitemap exists in this snapshot; robots.txt permits crawling but contains no sitemap directive. Keep noindex until domain-specific indexing rules and eligible pages are approved.
- First preparation change: complete homepage and ten category footers with direct Terms, Copyright and Advertising links, preserving the existing design, data and editorial workflows.

## Next acceptance gates (not complete)

1. Original editorial review: prioritize the 3 source-link gaps and 12 shorter pages; verify every consequential claim, timestamp, citation, image provenance and editorial review approval. Keep live originals available; do not mark any article as human-approved without the owner/designated editor. Review metadata host and canonical URLs.
2. Commercial rights: complete the publisher-rights register, including feed intermediaries, excerpts, images and market data. Retain sources; distinguish permitted, conditional, restricted and unresolved uses. Resolve issues before monetization; linkback alone is not permission.
3. Crawl/index readiness: prepare per-host separation of development noindex and reviewed production routes, validate sitemap output against the route list and approved articles, and confirm both hosts and redirects. Do not enable indexing or submit sitemap without launch approval and resolved release gates.
4. Privacy and consent: confirm operator, actual host analytics/data flows, retention, regional notices and certified CMP configuration. Existing policy describes planned ads; update only based on real configuration. Test consent, refusal and withdrawal before any ad requests.
5. Ad placement: start with a positive allowlist of individually reviewed Originals, not automatic sitewide monetization. Keep RSS aggregation, search, empty/utility pages and opening cover ad-free pending separate review. Preserve layout placeholders; do not insert a fabricated publisher ID or ads.txt.
6. Account/application: verify site ownership with the actual AdSense account only after the above gates; obtain genuine ads.txt record and use Google's account-specific instructions. Google approval cannot be guaranteed. No minimum traffic or article quota is asserted.

Google references: https://support.google.com/adsense/answer/9724 ; https://support.google.com/adsense/answer/7299563 ; https://support.google.com/publisherpolicies/answer/11190248 ; https://support.google.com/adsense/answer/13554116 .

---

# AdSense readiness — pre-launch audit, December 17, 2026 (Central time)

**Status: audit completed; application and monetization authorization remain on hold.** This is an internal project decision checklist, not Google approval, a legal opinion or an assertion of rights clearance. No news publisher, feed, headline, article, image, or data series was removed. No advertising code, account identifiers, consent vendor scripts or ads.txt entries were installed; test-site noindex remains.

## Verified repository snapshot

Base: [e045a6c](https://github.com/jonathan5langley/the-reporters/commit/e045a6c8bef913fdd97d9344acb7a6f50f6cc3a6).
- 133 configured news feeds; 1,599 article records in the inspected feed snapshot (updated 7:29 p.m. CST, December 17). Feed accessibility, attribution and editorial grouping do not prove commercial reproduction rights.
- 25 unique linked Originals article pages were found in the archive. All 25 exist, link to the centralized editorial-standards disclosure and retain noindex metadata. Thirteen have Article structured data; twelve do not. The latter includes short editorial previews. Rough HTML text counts (not article-body counts): 9 pages at or above 800 words and 12 below 400. Google publishes no fixed minimum article count or word count in its eligibility guidance.
- Three Originals had no external HTTP(S) source hyperlink in the inspected HTML: `full-time-work-affordability.html`, `congressional-stock-trading-privilege.html`, `rural-emergency-hospitals.html`. This is a link-presence check, not a factual verification or a conclusion the pieces have no supporting evidence. Coordinate with the Originals Desk to attach dated evidence and confirm all consequential claims; preserve the articles. The human-approved Originals sitemap allowlist is empty. Do not infer individual human review from Article schema or a published byline.
- Existing About, Contact, Editorial Standards, Corrections, Privacy, Terms, Copyright and Advertising pages provide a policy framework. The approved contact is mail@langley.media; inbox delivery/monitoring and exact legal operator identity are still unverified. No new identifier or legal entity is assumed.
- The homepage and category templates do not contain an active AdSense loader or real publisher ID in the inspected code. Sample placements are not paid inventory. Current public privacy notice describes external image/font requests, session storage, hosting and correspondence, not active AdSense data processing. Host-dashboard analytics and retention settings remain to be confirmed.
- Prior live verification: [browser regression run](https://github.com/jonathan5langley/the-reporters/actions/runs/50205914454) (269 checks, six Chromium widths) and [Lighthouse/deployment run](https://github.com/jonathan5langley/the-reporters/actions/runs/50206211718) (median desktop 93, mobile 73). Owner elected to defer further speed optimization unless an AdSense issue arises; speed is not an independently stated minimum eligibility score.

## Policy checks and remaining gates

| Area | Evidence / decision | Status |
|---|---|---|
| Unique value and navigation | Originals, curated source comparisons, Data Center, Accountability, ten category URLs; Google judges the actual pages | Prepared; Google review not conducted |
| Editorial verification | Central fictional/AI authorship disclosure exists; per-article evidence and human approval outstanding | Hold on unreviewed monetized pages |
| Replicated content and rights | See publisher-rights-register.md; Google prohibits ads alongside copied content without added value and copyright infringement. Known examples of publisher terms restricting commercial usage require resolution. | Rights review open; keep sources and articles unchanged |
| Privacy | Conditional Google disclosure prepared; no Google ad tracking switched on | Verify operator, retention, host settings, data flow and privacy choices before activation |
| Consent | Certified TCF-compatible CMP for relevant Google ad serving in EEA/UK/Switzerland; configure consent, refusal, withdrawal and applicable US state privacy choices after owner/account settings confirmed | Not implemented; no ads |
| Advertising placement | Sample placements noncommercial; ads to be unmistakably labeled, separate from controls, and manually scoped, not placed globally by default | No paid units active |
| Site/account | Use thereporters.com only after approved domain cutover; confirm Google account ownership, payment/legal details, site review and crawler access | Separate owner/account and launch gates |
| ads.txt | No authorized seller record exists in repository; generate only from genuine owner account instructions | Not installed; do not invent publisher ID |

## Safe monetization sequence

1. Preserve all feeds, article records, and current site layout. Obtain a documented basis for commercial display of each selected third-party text/image/market dataset, including applicable contractual limits and underlying publisher rights. RSS availability, hotlinking, and linkback do not establish permission. Escalate confirmed limitations and substantive complaints to the owner and qualified counsel before commercial use. Do not delete a whole publisher or an article merely because its status is uncertain.
2. Coordinate with Originals Desk and owner: review individual Originals for evidence, rights, non-fabricated sourcing and policy suitability. Preserve the existing explicit approval gate. Build further substantive editorial analysis without using an invented minimum article quota.
3. Use a page-specific positive allowlist for future live ad code. Start with substantively reviewed original editorial pages only, after individual approval. Keep homepage, category aggregation pages, search results, navigation-only/empty/error pages, cover/dialogs, and any restricted or unclear material ad-free pending separate review. Data Center/Accountability may be considered only after own content/data terms and policy review. This reduces risk, not a guarantee of whole-site approval or a substitute for resolving rights. Avoid automatic sitewide placement, ad refreshes, deceptive placement and incentivized clicks; review ad behavior on mobile and desktop. Disable real ad requests during automated monitor/testing.
4. Confirm legal operator, privacy contact, data collection, retention, consent and state privacy obligations. Configure a certified CMP using the owner's real account, test acceptance/refusal/withdrawal, and verify non-consenting users receive only permitted processing. Update privacy policy to reflect actual data flows before activation. No ad requests until required permissions and consent handling verified.
5. Separately approve migration and indexing, verify the live production domain and accessible verification paths/crawler access, verify Search Console if applicable, and use the owner’s authenticated AdSense account. Use the ownership method shown by AdSense, request Google review only after the gates above are resolved, and install the actual seller ID using Google's exact ads.txt instructions when applicable. Never insert dummy or borrowed IDs. Review the Policy Center and any site review result. Only enable ads once the owner explicitly approves actual implementation and Google approves the site; turn off relevant serving if a policy issue occurs. Google review time and approval are not guaranteed.

## Official references (reviewed December 17)
- Eligibility: https://support.google.com/adsense/answer/9724
- Page readiness: https://support.google.com/adsense/answer/7299563
- Replicated content: https://support.google.com/publisherpolicies/answer/11190248
- Intellectual property: https://support.google.com/publisherpolicies/answer/10402772
- Privacy disclosures: https://support.google.com/publisherpolicies/answer/10437794
- Google data use: https://policies.google.com/technologies/partner-sites
- Certified CMP requirements: https://support.google.com/adsense/answer/13554116
- Google CMP: https://support.google.com/adsense/answer/16918505
- Placement and invalid traffic: https://support.google.com/adsense/answer/1346295 and https://support.google.com/adsense/answer/2660562
- Site review: https://support.google.com/adsense/answer/7584263
- ads.txt verification: https://support.google.com/adsense/answer/12171244 and https://support.google.com/adsense/answer/7679060

## Previous checklist (retained for historical context)

# AdSense readiness

Internal project checklist, not Google approval or official numerical requirements.

Official references:
- https://support.google.com/adsense/answer/9724
- https://support.google.com/adsense/answer/81904
- https://support.google.com/adsense/answer/7299563
- https://support.google.com/adsense/answer/10502938
- https://support.google.com/adsense/answer/48182

## Before application
- [ ] Build a substantial library of original, reviewed articles. Internal aspiration: 100 articles; no fixed Google minimum claimed.
- [ ] Verify calculations, primary sources, dates, and claims. No fabricated reporting or credentials. Maintain clear AI-assisted persona disclosures and no em dashes in original articles.
- [ ] Provide permanent article and section URLs, archive, author profiles, and navigation.
- [ ] Audit all publisher feeds, excerpts, images and market data for applicable rights; attribution alone is not permission. Disable unlicensed uses where required.
- [ ] Verify publisher identity, contact details, editorial standards and corrections process.
- [ ] Review actual data collection, privacy disclosures, consent and applicable certified CMP requirements before ads.
- [ ] Test links, accessibility, mobile, Safari, Chrome, Firefox and Edge; verify performance and live deployment.
- [ ] Connect thereporters.com and configure redirects, canonical URLs, indexing and sitemap; remove development noindex only from approved pages.
- [ ] Verify Search Console ownership; submit sitemap.
- [ ] Complete public launch; do not apply with unfinished or draft pages.
- [ ] Apply through owner's AdSense account; verify ownership and use actual publisher ID for ads.txt when available.
- [ ] Avoid ads on low-value, navigation-only, unreviewed or restricted pages; review placements and invalid traffic risks.

No approval guaranteed. Do not enable automated publication or advertising until relevant review gates are met. Current four original articles are development previews, not verified publication-ready content.

