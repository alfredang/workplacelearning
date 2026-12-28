<div align="center">

# Workplace Learning

[![Static HTML](https://img.shields.io/badge/Static-HTML%2FCSS%2FJS-0f5f55)](#tech-stack)
[![Node.js](https://img.shields.io/badge/Enquiry%20API-Node.js-3c873a)](#enquiry-endpoint)
[![Coolify](https://img.shields.io/badge/Deploy-Coolify%20%28Docker%29-222222)](#deployment)
[![License: MIT](https://img.shields.io/badge/License-MIT-d99a29.svg)](LICENSE)

**LEA and NACE workplace learning project website for Singapore enterprises exploring AI transformation, job redesign, and grant-fit discovery.**

[Live Demo](https://workplacelearning.tertiaryinfotech.com/) · [Report Bug](https://github.com/alfredang/workplacelearning/issues) · [Request Feature](https://github.com/alfredang/workplacelearning/issues)

</div>

## Screenshot

![Workplace Learning home screen](screenshot.png)

## About

Workplace Learning is a single-page lead generation website for LEA and NACE workplace learning enquiries. It explains workplace learning, AI transformation, job redesign, grant pathways, the consultation process, testimonials, and enquiry options in one static site.

The enquiry form posts to `/api/enquiry` on the same site. A small dependency-free Node server (`server.mjs`) validates and scores the lead, stores it, emails it to `angch@tertiaryinfotech.com`, and returns a JSON response to the browser.

## Features

- SEO-focused landing page for LEA and NACE workplace learning searches
- Hero section with generated workplace transformation visual
- Workplace learning, AI transformation, and job redesign content
- LEA/NACE grant-fit explanation with careful eligibility wording
- Visual process timeline from discovery to project start
- Lead magnet CTAs for a grant-fit checklist, AI/job redesign map, and eligibility snapshot
- Testimonials and WhatsApp floating enquiry widget
- Enquiry form with UTM/referrer capture and consent tracking
- Built-in enquiry endpoint: validation, honeypot, per-IP rate limit, lead scoring, formatted HTML email
- Dockerfile for Coolify deployment

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML, CSS, JavaScript |
| Enquiry endpoint | Node.js (`server.mjs`, no dependencies) |
| Lead storage | `leads.jsonl` on a persistent volume |
| Email delivery | Gmail API or Resend |
| Hosting | Coolify (Dockerfile) |
| SEO | Meta tags, canonical URL, sitemap, robots.txt, JSON-LD |

## Architecture

```text
Visitor
  |
  v
server.mjs (Coolify, Docker)
  |-- serves index.html, styles.css, script.js, assets/
  |
  v
POST /api/enquiry
  |-- origin check, honeypot, validation, rate limit
  |-- score lead, build styled email HTML
  |
  v
data/leads.jsonl (persistent volume)
  |
  v
Gmail API or Resend -> angch@tertiaryinfotech.com (Reply-To: enquirer)
  |
  v
JSON response to browser
```

## Project Structure

```text
workplacelearning/
├── .github/workflows/deploy-pages.yml
├── assets/workplace-learning-hero.png
├── index.html
├── styles.css
├── script.js
├── robots.txt
├── sitemap.xml
├── screenshot.png
├── server.mjs
├── Dockerfile
├── .env.example
└── README.md
```

## Getting Started

Run the site and the enquiry endpoint (Node 20 or later, nothing to install):

```bash
MAIL_DRY_RUN=true node server.mjs
```

Then open `http://localhost:3000`. With `MAIL_DRY_RUN=true` the enquiry email is logged instead of sent.

## Enquiry Endpoint

`POST /api/enquiry` accepts the form as JSON and replies `{ ok, message }`.

- Requires name, a valid email, company, project challenge and consent. Anything else gets a 422 and no email.
- Hidden honeypot field, same-origin check and a limit of 5 enquiries per IP per 10 minutes.
- Each accepted lead is appended to `DATA_DIR/leads.jsonl` and emailed to `LEAD_EMAIL_TO`.
- `GET /healthz` shows which mail transport is active.

Configuration is by environment variable; see `.env.example`. Set either the Gmail API variables or `RESEND_API_KEY`.

## Deployment

The live site, `https://workplacelearning.tertiaryinfotech.com/`, runs on Coolify.

1. Build pack: **Dockerfile**, port `3000`. A static (nginx) deployment cannot serve `/api/enquiry`.
2. Environment variables: the mail settings from `.env.example`.
3. Persistent storage: mount a volume at `/app/data` so `leads.jsonl` survives redeploys.
4. Push to `main` and redeploy. Check `https://workplacelearning.tertiaryinfotech.com/healthz`.

## References

- [IAL Consultancy Services](https://www.ial.edu.sg/for-corporates/consultancy-services/)
- [GoBusiness NACE](https://skillsfuture.gobusiness.gov.sg/support-and-programmes/national-centre-of-excellence-for-workplace-learning-nace)

## Developed By

Powered by [Tertiary Infotech Academy Pte Ltd](https://www.tertiaryinfotech.com/).
