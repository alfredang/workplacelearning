# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

A single-page static website (LEA/NACE workplace learning lead generation for Singapore enterprises) plus one small dependency-free Node server, `server.mjs`, that serves the pages and handles the enquiry form. The frontend is plain HTML/CSS/JS. There is no build step and no package.json.

**Temporary state (28 Dec 2026):** the live Coolify app is still on the static build pack, so `index.html` `form.action` points at the old n8n webhook (`https://n8n.tertiaryinfotech.com/webhook/92d357d5-...`) and `server.mjs` is not running in production. That webhook emails every unvalidated hit (junk leads and bounces). Once Coolify is switched to the Dockerfile build pack with mail variables set, change `form.action` back to `/api/enquiry` and deactivate the n8n workflow. The rest of this file describes that target setup.

## Commands

```bash
# Run the site with the enquiry endpoint (Node 20+, no install)
MAIL_DRY_RUN=true node server.mjs      # http://localhost:3000, emails are logged, not sent

# Same thing in Docker
docker build -t workplacelearning . && docker run --rm -p 3000:3000 -e MAIL_DRY_RUN=true workplacelearning
```

There are no tests, linters, or bundlers. `python3 -m http.server` still shows the pages, but the form needs `server.mjs`.

**Hosting / deployment: Coolify, NOT GitHub Pages.** The live domain `workplacelearning.tertiaryinfotech.com` resolves to a self-hosted Coolify server (`72.61.151.123`). The app must use the **Dockerfile** build pack (port 3000), not the static/nginx one: on a static host `/api/enquiry` does not exist and the form fails. Set the mail variables from `.env.example` in the app's environment variables on Coolify and mount a persistent volume at `/app/data`. `GET /healthz` reports which mail transport is active (`"mail":"not configured"` means enquiries will fail). To ship a change: commit and push to `main`, then let Coolify redeploy. `.github/workflows/deploy-pages.yml` and `CNAME` are vestigial; the form cannot work on GitHub Pages.

## Architecture

- `index.html`: all page content and the enquiry `<form>` (`action="/api/enquiry"`, same origin).
- `styles.css`: all styling.
- `script.js`: (1) UTM/referrer attribution capture + async JSON POST of the form, (2) the floating WhatsApp widget, (3) submission balloon animation.
- `server.mjs`: static file server (allowlist: only the public files and `assets/`) and `POST /api/enquiry`.

**Lead flow:** `script.js` merges UTM params and referrer with the form fields and POSTs JSON to `/api/enquiry`. `server.mjs` rejects foreign origins, silently drops honeypot hits, validates (name, real email, company, challenge, consent; a failure returns 422 and sends nothing), rate limits per IP (5 per 10 minutes), scores the lead, appends it to `DATA_DIR/leads.jsonl`, and emails `LEAD_EMAIL_TO` with Reply-To set to the enquirer, through the Gmail API or Resend. It returns `{ ok, message }`, which `script.js` shows in the status element. If the email cannot be sent the visitor sees an error and is pointed to email/WhatsApp; the lead is still in `leads.jsonl`.

## Conventions

- **Cache-busting stylesheet link:** `index.html` references the stylesheet as `styles.css?v=<YYYYMMDD-label>`. Bump this query string whenever `styles.css` changes so returning visitors get the update (e.g. `?v=20260630-footer-copyright`).
- **Footer attribution** ("Powered by Tertiary Infotech Academy Pte Ltd") and the centered copyright line live at the bottom of the `<footer>` in `index.html` — keep both.
- Note duplicated literals to keep in sync: the WhatsApp phone number appears in both `script.js` (`phone` const) and the footer links in `index.html`; the lead recipient default appears in `server.mjs` and `.env.example`.

## SEO

This site is SEO-sensitive: it ships `robots.txt`, `sitemap.xml`, a canonical URL, hreflang tags, and JSON-LD in `index.html`. Update `sitemap.xml` and the canonical/OG/JSON-LD metadata together when URLs or page content change.
