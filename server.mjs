// Web server for the workplace learning site: serves the static pages and
// handles the enquiry form at POST /api/enquiry. No dependencies.
//
// An enquiry is validated, rate limited, appended to DATA_DIR/leads.jsonl and
// emailed to LEAD_EMAIL_TO. Mail transport, first one configured wins:
//   1. Gmail API  GMAIL_USER, GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN
//   2. Resend     RESEND_API_KEY (+ EMAIL_FROM_LEADS)
// MAIL_DRY_RUN=true logs the email instead of sending it (local testing only).

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

// Local convenience: read .env when present. Real environment variables win.
if (fs.existsSync(path.join(ROOT, ".env"))) {
  for (const line of fs.readFileSync(path.join(ROOT, ".env"), "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  }
}

const env = process.env;
const PORT = Number(env.PORT || 3000);
const DATA_DIR = env.DATA_DIR || path.join(ROOT, "data");
const LEAD_EMAIL_TO = (env.LEAD_EMAIL_TO || "angch@tertiaryinfotech.com")
  .split(",").map((x) => x.trim()).filter(Boolean);
const EMAIL_FROM = env.EMAIL_FROM_LEADS || "Workplace Learning <enquiry@tertiaryinfotech.com>";
const ALLOWED_ORIGINS = (env.ALLOWED_ORIGINS ||
  "https://workplacelearning.tertiaryinfotech.com,http://localhost:3000,http://localhost:8080")
  .split(",").map((x) => x.trim()).filter(Boolean);
const RATE_MAX = Number(env.RATE_LIMIT_MAX || 5); // enquiries per IP per window
const RATE_WINDOW_MS = Number(env.RATE_LIMIT_WINDOW_MIN || 10) * 60_000;
const MAX_BODY_BYTES = 20_000;

// Only these files are public. Everything else in the folder (.env, this
// server, the lead store) is never served.
const PUBLIC_FILES = new Set([
  "index.html", "styles.css", "script.js", "favicon.svg",
  "robots.txt", "sitemap.xml", "screenshot.png"
]);
const PUBLIC_DIRS = ["assets/"];
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".gif": "image/gif", ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8",
  ".pdf": "application/pdf", ".woff2": "font/woff2", ".json": "application/json"
};

// ---------- lead handling ----------

function clean(value, max = 300) {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

const EMAIL_RE = /^[^\s@<>"',;]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

export function buildLead(body) {
  const lead = {
    submittedAt: new Date().toISOString(),
    name: clean(body.name, 120),
    email: clean(body.email, 200),
    phone: clean(body.phone, 40),
    company: clean(body.company, 160),
    employeeCount: clean(body.employeeCount, 40),
    interest: clean(body.interest, 120),
    challenge: clean(body.challenge, 3000),
    leadMagnet: clean(body.leadMagnet, 120),
    consent: /^(yes|true|1|on)$/i.test(clean(body.consent)),
    source: clean(body.source) || "LEA NACE workplace learning website",
    pageUrl: clean(body.pageUrl, 500),
    referrer: clean(body.referrer, 500),
    utmSource: clean(body.utmSource, 120),
    utmMedium: clean(body.utmMedium, 120),
    utmCampaign: clean(body.utmCampaign, 120),
    utmTerm: clean(body.utmTerm, 120),
    utmContent: clean(body.utmContent, 120),
    userAgent: clean(body.userAgent, 400),
    leadMagnetSource: clean(body.leadMagnetSource, 120)
  };

  const errors = [];
  if (lead.name.length < 2) errors.push("your name");
  if (!EMAIL_RE.test(lead.email)) errors.push("a valid work email");
  if (lead.company.length < 2) errors.push("your company");
  if (lead.challenge.length < 10) errors.push("your project challenge (at least 10 characters)");
  if (!lead.consent) errors.push("your consent to be contacted");

  let score = 0;
  if (!/(gmail|yahoo|hotmail|outlook)\./i.test(lead.email)) score += 15;
  if (lead.company) score += 20;
  if (lead.employeeCount) score += 15;
  if (/AI|NACE|LEA|job redesign|productivity|grant|automation|digital/i.test(`${lead.interest} ${lead.challenge}`)) score += 30;
  if (lead.leadMagnet && !/no resource/i.test(lead.leadMagnet)) score += 10;
  if (lead.utmCampaign || lead.referrer) score += 5;
  lead.leadScore = score;
  lead.leadStatus = score >= 70 ? "Hot lead" : score >= 45 ? "Qualified lead" : "Needs follow-up";

  return { lead, errors };
}

function buildEmail(lead) {
  const row = (label, value) => `<tr>
    <td style="width: 185px; padding: 10px 12px; border: 1px solid #dfe8e3; background: #f6faf8; font-weight: 700; color: #0b3d3b;">${escapeHtml(label)}</td>
    <td style="padding: 10px 12px; border: 1px solid #dfe8e3; color: #102424;">${escapeHtml(value || "-")}</td>
  </tr>`;
  const wantsResource = lead.leadMagnet && !/no resource/i.test(lead.leadMagnet);
  const nextSteps = [
    "Reply within 1 business day.",
    "Confirm business challenge, target job roles, and project champion.",
    "Check LEA/NACE fit, company size, and grant documentation readiness.",
    wantsResource ? `Send: ${lead.leadMagnet}.` : "Offer the Workplace Learning Grant-Fit Checklist if relevant."
  ];
  const when = new Date(lead.submittedAt).toLocaleString("en-SG", {
    timeZone: "Asia/Singapore", dateStyle: "full", timeStyle: "short"
  });

  const subject = `Workplace Learning Project Lead from ${lead.company || lead.name}`;
  const html = `<div style="font-family: Arial, Helvetica, sans-serif; max-width: 720px; color: #102424; line-height: 1.55;">
  <div style="background: #0b3d3b; color: #ffffff; padding: 22px 24px; border-radius: 8px 8px 0 0;">
    <p style="margin: 0 0 6px; color: #d99a29; font-size: 12px; font-weight: 800; text-transform: uppercase;">LEA / NACE Workplace Learning Lead</p>
    <h2 style="margin: 0; font-size: 24px; line-height: 1.2;">${escapeHtml(lead.company)}</h2>
    <p style="margin: 10px 0 0; color: #dcebe6;">${escapeHtml(lead.leadStatus)} • Score ${lead.leadScore}/95</p>
  </div>
  <table cellpadding="0" cellspacing="0" style="border-collapse: collapse; width: 100%; border: 1px solid #dfe8e3; border-top: 0;">
    ${row("Submitted", `${when} (SGT)`)}
    ${row("Name", lead.name)}
    ${row("Email", lead.email)}
    ${row("Phone / WhatsApp", lead.phone)}
    ${row("Company", lead.company)}
    ${row("Employee Count", lead.employeeCount)}
    ${row("Main Interest", lead.interest)}
    ${row("Lead Magnet", lead.leadMagnet)}
    ${row("Consent", lead.consent ? "Yes" : "No")}
    ${row("UTM Campaign", lead.utmCampaign)}
    ${row("Source", lead.source)}
  </table>
  <div style="padding: 20px 24px; border: 1px solid #dfe8e3; border-top: 0; background: #ffffff;">
    <h3 style="margin: 0 0 10px; color: #0b3d3b;">Project Challenge</h3>
    <p style="margin: 0; white-space: pre-wrap;">${escapeHtml(lead.challenge)}</p>
  </div>
  <div style="padding: 20px 24px; border: 1px solid #dfe8e3; border-top: 0; background: #f6faf8;">
    <h3 style="margin: 0 0 10px; color: #0b3d3b;">Suggested Follow-Up</h3>
    <ol style="margin: 0; padding-left: 20px;">
      ${nextSteps.map((step) => `<li style="margin: 6px 0;">${escapeHtml(step)}</li>`).join("")}
    </ol>
  </div>
  <div style="padding: 16px 24px; border: 1px solid #dfe8e3; border-top: 0; border-radius: 0 0 8px 8px; background: #ffffff; color: #5d6d6b; font-size: 13px;">
    <p style="margin: 0 0 6px;">Page URL: ${escapeHtml(lead.pageUrl || "-")}</p>
    <p style="margin: 0 0 6px;">Referrer: ${escapeHtml(lead.referrer || "-")}</p>
    <p style="margin: 0;">User agent: ${escapeHtml(lead.userAgent || "-")}</p>
  </div>
</div>`;
  const text = [
    `Name: ${lead.name}`, `Email: ${lead.email}`, `Phone: ${lead.phone || "-"}`,
    `Company: ${lead.company}`, `Employee count: ${lead.employeeCount || "-"}`,
    `Interest: ${lead.interest || "-"}`, `Lead magnet: ${lead.leadMagnet || "-"}`,
    `Lead score: ${lead.leadScore} (${lead.leadStatus})`, "", "Challenge:", lead.challenge
  ].join("\n");

  return { subject, html, text };
}

// ---------- mail ----------

function transportName() {
  if (env.MAIL_DRY_RUN === "true") return "dry-run";
  if (env.GMAIL_USER && env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET && env.GMAIL_REFRESH_TOKEN) return "gmail";
  if (env.RESEND_API_KEY) return "resend";
  return null;
}

const b64 = (value) => Buffer.from(value, "utf8").toString("base64");
const encodedWord = (value) => `=?UTF-8?B?${b64(value)}?=`;

async function sendMail({ to, replyTo, subject, html, text }) {
  const transport = transportName();
  if (!transport) throw new Error("No mail transport configured");

  if (transport === "dry-run") {
    console.log(`[mail dry-run] to=${to.join(",")} replyTo=${replyTo} subject=${subject}`);
    return;
  }

  if (transport === "gmail") {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: env.GMAIL_CLIENT_ID,
        client_secret: env.GMAIL_CLIENT_SECRET,
        refresh_token: env.GMAIL_REFRESH_TOKEN,
        grant_type: "refresh_token"
      })
    });
    const token = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !token.access_token) throw new Error(`Gmail token request failed (${tokenRes.status})`);

    const boundary = `b_${Date.now().toString(36)}`;
    const mime = [
      `From: Workplace Learning <${env.GMAIL_USER}>`,
      `To: ${to.join(", ")}`,
      `Reply-To: ${replyTo}`,
      `Subject: ${encodedWord(subject)}`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      b64(text).replace(/(.{76})/g, "$1\r\n"),
      `--${boundary}`,
      "Content-Type: text/html; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      b64(html).replace(/(.{76})/g, "$1\r\n"),
      `--${boundary}--`
    ].join("\r\n");

    const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ raw: Buffer.from(mime, "utf8").toString("base64url") })
    });
    if (!res.ok) throw new Error(`Gmail send failed (${res.status})`);
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: EMAIL_FROM, to, reply_to: replyTo, subject, html, text })
  });
  if (!res.ok) throw new Error(`Resend send failed (${res.status})`);
}

// ---------- http ----------

const hits = new Map(); // ip -> timestamps of recent enquiries

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, times] of hits) {
    if (times.every((t) => now - t >= RATE_WINDOW_MS)) hits.delete(ip);
  }
}, 60_000).unref();

function json(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const FAIL_MESSAGE = "Unable to send enquiry. Please email or WhatsApp us directly.";
const THANKS = "Thank you for your submission, we will get back to you as soon as possible.";

async function handleEnquiry(req, res) {
  const origin = req.headers.origin;
  if (origin && !ALLOWED_ORIGINS.includes(origin)) {
    return json(res, 403, { ok: false, message: FAIL_MESSAGE });
  }
  if (!/^application\/json/i.test(req.headers["content-type"] || "")) {
    return json(res, 415, { ok: false, message: FAIL_MESSAGE });
  }

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket.remoteAddress || "unknown";

  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    return json(res, 400, { ok: false, message: FAIL_MESSAGE });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json(res, 400, { ok: false, message: FAIL_MESSAGE });
  }

  // Honeypot: bots that fill the hidden field get a success reply and nothing is sent.
  if (clean(body.website)) return json(res, 200, { ok: true, message: THANKS });

  const { lead, errors } = buildLead(body);
  if (errors.length) {
    return json(res, 422, { ok: false, message: `Please provide ${errors.join(", ")}.` });
  }
  if (rateLimited(ip)) {
    return json(res, 429, { ok: false, message: "Too many enquiries from this connection. Please try again later or WhatsApp us." });
  }

  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.appendFileSync(path.join(DATA_DIR, "leads.jsonl"), `${JSON.stringify({ ...lead, ip })}\n`);
  } catch (error) {
    console.error("[enquiry] could not store lead:", error.message);
  }

  try {
    await sendMail({ to: LEAD_EMAIL_TO, replyTo: lead.email, ...buildEmail(lead) });
  } catch (error) {
    console.error("[enquiry] email failed:", error.message);
    return json(res, 502, { ok: false, message: FAIL_MESSAGE });
  }

  console.log(`[enquiry] sent: ${lead.company} (${lead.leadStatus})`);
  return json(res, 200, { ok: true, message: THANKS, leadStatus: lead.leadStatus, leadMagnet: lead.leadMagnet });
}

function serveStatic(req, res, pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname).replace(/^\/+/, "") || "index.html";
  } catch {
    rel = "";
  }
  const normal = path.posix.normalize(rel);
  const allowed = !normal.startsWith("..") &&
    (PUBLIC_FILES.has(normal) || PUBLIC_DIRS.some((dir) => normal.startsWith(dir)));
  const file = path.join(ROOT, normal);

  if (!allowed || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Not found");
  }
  const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": type,
    "Cache-Control": type.startsWith("text/html") ? "no-cache" : "public, max-age=3600",
    "X-Content-Type-Options": "nosniff"
  });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");

  if (pathname === "/api/enquiry") {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return json(res, 405, { ok: false, message: "Method not allowed" });
    }
    return handleEnquiry(req, res).catch((error) => {
      console.error("[enquiry] unexpected error:", error);
      if (!res.headersSent) json(res, 500, { ok: false, message: FAIL_MESSAGE });
    });
  }
  if (pathname === "/healthz") {
    return json(res, 200, { ok: true, mail: transportName() || "not configured" });
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    return res.end();
  }
  return serveStatic(req, res, pathname);
});

server.listen(PORT, () => {
  console.log(`Workplace learning site on :${PORT} (mail: ${transportName() || "NOT CONFIGURED"})`);
});
