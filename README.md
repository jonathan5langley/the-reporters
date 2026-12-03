# The Reporters — prototype starter

This is a static, mobile-friendly news homepage plus a GitHub Actions RSS collector.

## What it does
- Displays publisher-attributed headlines and short feed descriptions.
- Links readers to the original publisher; it does not republish full articles.
- Refreshes feeds hourly using GitHub Actions (scheduled runs can be delayed by GitHub).
- Deduplicates exact normalized headlines and records per-feed errors in `data/articles.json`.
- Uses a simple static front end suitable for Cloudflare Pages.

## Important prototype notes
- RSS endpoints can change, block automated requests, or have different terms. The initial list is a starting configuration, not a claim that every feed has been validated.
- Check publisher terms and permissions before launch. Do not reproduce full copyrighted articles without a license.
- Image availability varies by feed. Images are used only when provided in the RSS metadata.
- This prototype does not yet perform semantic story clustering, fact-checking, editorial review, or robust duplicate detection across differently worded headlines.
- GitHub Actions scheduled jobs are not guaranteed to run at the exact minute.
- The RSS collector writes feed diagnostics to `data/articles.json`; a later admin/monitoring page can expose them.

## Deploy to Cloudflare Pages using Git integration
1. Create a new **public or private** GitHub repository named `the-reporters`.
2. Upload the contents of this folder to the repository root (including the hidden `.github` folder).
3. In Cloudflare dashboard, open **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
4. Authorize GitHub and select `the-reporters`.
5. Framework preset: **None**. Build command: leave blank. Build output directory: `.` (the repository root).
6. Deploy. Cloudflare will assign a `*.pages.dev` test address.
7. In GitHub, open **Actions** and enable workflows if prompted. Run **Refresh news feeds** manually once to populate the first headlines.
8. Confirm the next scheduled workflow succeeds. Then review `data/articles.json` and update `feeds.json` to replace any failed sources.

## Local preview
Open `index.html` in a browser. For live RSS data, first run:
```bash
python -m pip install feedparser requests
python scripts/fetch_feeds.py
```
Then serve the folder with a local static server, for example:
```bash
python -m http.server 8000
```
Open `http://localhost:8000`.

## Before public launch
- Verify every feed endpoint and its terms.
- Replace the placeholder contact in the User-Agent with a real editorial contact.
- Add About, Contact, Corrections, Privacy, Terms, and Advertising pages.
- Establish editorial review and correction policies.
- Add social metadata, analytics with privacy controls, accessibility checks, and security review.
- Configure domain only after approval.
