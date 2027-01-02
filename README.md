<p align="center">
  <img src="https://raw.githubusercontent.com/sproutaac/.github/main/brand/sprout-mark.png" width="88" alt="Sprout AAC logo">
</p>

# Sprout AAC — Website

Marketing and waitlist site for [Sprout AAC](https://sproutaac.org) — a free, offline-first AAC app for children who communicate differently.

<p>
  <!-- Badges are committed SVGs so they load even when shields.io doesn't -->
  <a href="https://sproutaac.org"><img src="docs/badges/website.svg" alt="Website: sproutaac.org"/></a>
  <a href="https://github.com/sproutaac/website/actions/workflows/deploy.yml"><img src="https://github.com/sproutaac/website/actions/workflows/deploy.yml/badge.svg" alt="Deploy status"/></a>
  <a href="https://github.com/sproutaac/website/actions/workflows/validate.yml"><img src="https://github.com/sproutaac/website/actions/workflows/validate.yml/badge.svg" alt="Validate status"/></a>
  <a href="LICENSE"><img src="docs/badges/license-mit.svg" alt="License: MIT"/></a>
</p>

![Sprout AAC website](https://sproutaac.org/og-image.png)

## Stack

- **Hosting:** Cloudflare Pages
- **Backend:** Cloudflare Pages Functions (JS)
- **Database:** Cloudflare D1 (SQLite)
- **Email:** Resend sends the site's emails (waitlist confirmations, signup alerts, broadcasts). Mail to hello@sproutaac.org is Google Workspace (an alias on matthew@sproutaac.org); Resend's records live on `send.sproutaac.org` and `resend._domainkey`, so don't remove them

## Project structure

```
public/
  index.html          # Full marketing site (single file, inline CSS + JS), incl. the tablet live demo
  privacy.html        # Privacy policy
  brand.html          # Brand guide (/brand): logo, usage, colors, type, voice
  brand-assets/       # Downloads linked from /brand (logo SVG/PNG, app icon, social image)
  sprout-mark.svg     # Official logo (vector): nav logo + SVG favicon
  sprout-mark.png     # Logo PNG (used in structured data)
  favicon.ico         # 16/32/48px, rendered from the vector logo
  favicon.png         # 48px favicon
  apple-touch-icon.png  # 180px home-screen icon (cream app icon)
  og-image.png        # Link-preview image (1200×630); source template in sproutaac/.github/brand/social/templates
  robots.txt, sitemap.xml, llms.txt

functions/
  api/
    signup.js         # POST /api/signup — adds email to waitlist, sends confirmation
    count.js          # GET  /api/count  — active subscriber count (5min cache)
    unsubscribe.js    # GET  /api/unsubscribe — HMAC-verified one-click unsubscribe
  admin/              # all behind HTTP Basic auth: any username, ADMIN_KEY as the password
    index.js          # GET  /admin — overview: numbers, signups per week, latest signups, last email
    signups.js        # GET/POST /admin/signups — every signup with search, filters, CSV
                      #   (?format=csv) and per-person resubscribe / unsubscribe / beta / delete
    broadcast.js      # GET/POST /admin/broadcast — write, preview, test and send an email
                      #   to everyone or beta testers only, in batches, with a retry for failures

lib/
  security.js         # escaping, email check, admin auth, unsubscribe tokens, rate limit
  admin-layout.js     # shared admin page shell, nav and security headers
  broadcast-email.js  # the waitlist email (escaped) and draft checks
  broadcast-log.js    # history of sent waitlist emails (works before migration 0005 too)
  email-shell.js      # the shared layout of every email the site sends

migrations/
  0001_init.sql       # WaitlistSignup table
  0002_unsubscribe.sql
  0003_beta_tester.sql
  0004_rate_limit.sql
  0005_broadcast_log.sql  # sent-email history for /admin
  0006_broadcast_log_draft.sql  # keeps the full email with each history row

wrangler.toml         # Pages config, D1 binding
```

## Local development

```bash
npx wrangler pages dev public --d1 DB=<local-db-id>
```

Put local-only values in `.dev.vars` (gitignored): `ADMIN_KEY`, `UNSUB_SECRET`, `RESEND_API_KEY` and `NOTIFICATION_EMAIL`. To try the Email page without sending real email, set `RESEND_API_URL` to a local stand-in server; it defaults to `https://api.resend.com`.

## Deploy

Pushing to `main` deploys automatically via GitHub Actions (`.github/workflows/deploy.yml`, which runs `wrangler pages deploy public`). For a hotfix you can also deploy directly:

```bash
npx wrangler pages deploy public --project-name sproutaac-web
```

## Database

D1 database: `sproutaac-db`

```sql
CREATE TABLE "WaitlistSignup" (
  "id"           TEXT     NOT NULL PRIMARY KEY,
  "email"        TEXT     NOT NULL UNIQUE,
  "createdAt"    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "unsubscribed" INTEGER  NOT NULL DEFAULT 0,
  "betaTester"   INTEGER  NOT NULL DEFAULT 0
);
```

Useful commands:

```bash
# View all signups
npx wrangler d1 execute sproutaac-db --remote --command 'SELECT * FROM "WaitlistSignup" ORDER BY createdAt DESC'

# Apply a migration
npx wrangler d1 migrations apply sproutaac-db --remote

# Count active subscribers
npx wrangler d1 execute sproutaac-db --remote --command 'SELECT COUNT(*) FROM "WaitlistSignup" WHERE unsubscribed = 0'
```

## Environment secrets

Set via `npx wrangler pages secret put <NAME> --project-name sproutaac-web`. A secret only reaches new deployments, so redeploy after changing one.

| Secret | Purpose |
|---|---|
| `ADMIN_KEY` | Password for `/admin/*` (HTTP Basic, any username) |
| `UNSUB_SECRET` | Signs unsubscribe links (falls back to `ADMIN_KEY`). Changing it breaks every link already sent |
| `RESEND_API_KEY` | Sends every email the site sends |
| `NOTIFICATION_EMAIL` | Where new-signup alerts go, and the address the Email page's test box starts with |

## Email flow

1. New signup → confirmation email to signee + admin notification to `NOTIFICATION_EMAIL`
2. Unsubscribe tokens are HMAC-SHA256(email, UNSUB_SECRET), URL-safe base64, so nothing is stored. The link opens a confirm page first (mail scanners open every link); mail apps' one-click unsubscribe posts straight to it
3. Emails from `/admin/broadcast` go to everyone subscribed or only beta testers, in batches of 10 with retries, each with its own unsubscribe link. Each send is logged, with the full email, in `BroadcastLog`

## Contributing

See [CONTRIBUTING.md](https://github.com/sproutaac/.github/blob/main/CONTRIBUTING.md). Copy and content improvements are welcome — no Flutter knowledge required.

## App repo

[github.com/sproutaac/app](https://github.com/sproutaac/app)

## Brand assets

The official logo, colors, and social images live in [`sproutaac/.github/brand`](https://github.com/sproutaac/.github/tree/main/brand), with a public guide at [sproutaac.org/brand](https://sproutaac.org/brand). `sprout-mark.svg` is the master. The favicons, `apple-touch-icon.png`, `og-image.png`, and everything in `public/brand-assets/` are generated from the files there; regenerate them rather than editing them by hand.
