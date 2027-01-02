// Shared page shell for the admin pages under /admin: one nav, one style,
// and the security headers. Cloudflare doesn't apply public/_headers to
// Functions responses, so admin pages set their own here.

import { escapeHtml } from './security.js';

export const ADMIN_PAGES = [
  { path: '/admin', label: 'Overview' },
  { path: '/admin/signups', label: 'Signups' },
  { path: '/admin/broadcast', label: 'Email' },
];

const STYLE = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  /* Class styles like .btn set display, which would beat the hidden attribute */
  [hidden] { display: none !important; }
  /* Same palette, type and texture as sproutaac.org */
  :root {
    --forest: #0F5C2E; --green: #1A8C45; --mid: #3DC46A; --fresh: #A8F0C0;
    --cream: #FAF7F2; --warm: #F3EDE3; --charcoal: #1C1C1A; --muted: #6B6860; --line: #E2D9CC;
    --font-serif: 'Lora', Georgia, serif;
    --font-sans: 'DM Sans', system-ui, sans-serif;
  }
  body { background: var(--cream); color: var(--charcoal); font-family: var(--font-sans); font-size: 16px; line-height: 1.65; min-height: 100vh; position: relative; }
  body::before {
    content: ''; position: fixed; inset: 0; pointer-events: none; z-index: 9999; opacity: 0.6;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.04'/%3E%3C/svg%3E");
  }
  a { color: var(--forest); }

  .topbar { position: sticky; top: 0; z-index: 100; background: rgba(250, 247, 242, 0.92); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border-bottom: 1px solid var(--line); }
  .topbar-inner { max-width: 1100px; margin: 0 auto; padding: 14px 32px; display: flex; align-items: center; gap: 28px; flex-wrap: wrap; }
  .brand { display: flex; align-items: center; gap: 10px; text-decoration: none; color: var(--forest); }
  .brand img { height: 36px; width: auto; }
  .brand-name { font-family: var(--font-serif); font-size: 20px; font-weight: 700; letter-spacing: -0.3px; line-height: 1.1; }
  .brand-badge { font-size: 9px; font-weight: 600; letter-spacing: 1.5px; color: var(--green); line-height: 1.2; }
  .brand-admin { align-self: center; font-size: 11px; font-weight: 600; letter-spacing: 1px; text-transform: uppercase; color: var(--muted); background: var(--warm); border: 1px solid var(--line); border-radius: 20px; padding: 2px 10px; margin-left: 4px; }
  .tabs { display: flex; gap: 6px; flex-wrap: wrap; }
  .tab { color: var(--forest); text-decoration: none; font-size: 14px; font-weight: 500; padding: 8px 18px; border-radius: 30px; transition: background 0.2s, color 0.2s; }
  .tab:hover { background: var(--warm); }
  .tab[aria-current="page"] { background: var(--forest); color: white; }
  .site-link { margin-left: auto; color: var(--forest); font-size: 14px; font-weight: 500; text-decoration: none; }
  .site-link:hover { color: var(--green); text-decoration: underline; text-underline-offset: 4px; }

  main { max-width: 1100px; margin: 0 auto; padding: 56px 32px 96px; }
  .eyebrow { font-size: 11px; font-weight: 600; letter-spacing: 2.5px; text-transform: uppercase; color: var(--green); margin-bottom: 14px; }
  h1 { font-family: var(--font-serif); font-size: clamp(30px, 4vw, 44px); font-weight: 700; line-height: 1.15; letter-spacing: -0.5px; margin-bottom: 10px; }
  h1 em, h2 em { font-style: italic; color: var(--forest); }
  h2 { font-family: var(--font-serif); font-size: 22px; font-weight: 700; letter-spacing: -0.2px; margin-bottom: 6px; }
  .subtitle { font-size: 17px; color: var(--muted); margin-bottom: 40px; max-width: 640px; }
  .subtitle strong { color: var(--forest); font-weight: 600; }
  .section-note { font-size: 15px; color: var(--muted); margin-bottom: 22px; }

  .card { background: white; border-radius: 20px; border: 1.5px solid var(--line); padding: 32px; margin-bottom: 24px; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr)); gap: 16px; margin-bottom: 28px; }
  .stat { background: white; border: 1.5px solid var(--line); border-radius: 16px; padding: 20px 24px; }
  .stat-num { font-family: var(--font-serif); font-size: 34px; font-weight: 700; color: var(--forest); line-height: 1.15; }
  .stat-label { font-size: 13px; color: var(--muted); margin-top: 2px; }

  label, .label { display: block; font-size: 11px; font-weight: 600; letter-spacing: 1.5px; text-transform: uppercase; color: var(--muted); margin-bottom: 8px; }
  .label-note { font-weight: 400; text-transform: none; letter-spacing: 0; font-size: 13px; }
  input[type=text], input[type=email], input[type=url], textarea { width: 100%; padding: 13px 16px; border: 1.5px solid var(--line); border-radius: 12px; font-size: 16px; font-family: inherit; color: var(--charcoal); background: var(--cream); transition: border-color 0.2s, background 0.2s, box-shadow 0.2s; outline: none; resize: vertical; }
  input:focus, textarea:focus { border-color: var(--green); background: white; box-shadow: 0 0 0 3px rgba(61, 196, 106, 0.15); }
  .field { margin-bottom: 22px; }
  .field:last-child { margin-bottom: 0; }
  .hint { font-size: 13px; color: var(--muted); margin-top: 6px; }
  .row { display: flex; gap: 14px; flex-wrap: wrap; }
  .row > .field { flex: 1 1 240px; }

  .btn { display: inline-block; padding: 13px 26px; border-radius: 12px; font-size: 15px; font-weight: 600; cursor: pointer; border: none; font-family: inherit; text-decoration: none; white-space: nowrap; transition: background 0.2s, transform 0.15s, box-shadow 0.2s, border-color 0.2s, color 0.2s; }
  .btn-primary { background: var(--forest); color: white; }
  .btn-primary:hover:not(:disabled) { background: var(--green); transform: translateY(-2px); box-shadow: 0 8px 24px rgba(15, 92, 46, 0.25); }
  .btn-primary:active { transform: translateY(0); }
  .btn-secondary { background: white; color: var(--forest); border: 1.5px solid var(--line); }
  .btn-secondary:hover:not(:disabled) { border-color: var(--green); color: var(--green); }
  .btn:disabled { opacity: 0.55; cursor: not-allowed; }
  .actions { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }

  .notice { padding: 16px 20px; border-radius: 12px; font-size: 15px; font-weight: 500; margin-top: 18px; }
  .notice[hidden] { display: none; }
  .notice-ok { background: #EEF9F1; color: var(--forest); border: 1.5px solid var(--fresh); }
  .notice-error { background: #FDF1EF; color: #9B2C1F; border: 1.5px solid #F2C4BC; }
  .notice-warn { background: var(--warm); color: #6B4A1E; border: 1.5px solid #E6CFA8; }

  .pill { display: inline-block; font-size: 10px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; border-radius: 20px; padding: 2px 9px; margin-left: 8px; vertical-align: middle; }
  .pill-beta { background: #E3F6E9; color: var(--forest); }
  .pill-unsub { background: var(--warm); color: var(--muted); }

  @media (max-width: 700px) {
    .stats { grid-template-columns: 1fr 1fr; gap: 12px; }
    .stat { padding: 16px 18px; }
    .topbar-inner { padding: 12px 20px; gap: 10px 16px; }
    .site-link { display: none; }
    .tabs { width: 100%; }
    .tab { padding: 7px 14px; }
    main { padding: 36px 20px 72px; }
    .card { padding: 24px 20px; }
  }
  @media (prefers-reduced-motion: reduce) { .btn, .tab { transition: none; } .btn-primary:hover:not(:disabled) { transform: none; } }
`;

// Signup times in Arizona time (no daylight saving), where Sprout is run
export function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return escapeHtml(String(iso));
  return d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Phoenix' });
}

export function makeNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

export function adminHeaders(nonce) {
  return {
    'Content-Type': 'text/html;charset=UTF-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': [
      "default-src 'self'",
      `script-src 'nonce-${nonce}'`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src https://fonts.gstatic.com",
      "img-src 'self' data: https://sproutaac.org",
      "connect-src 'self'",
      "frame-src 'self'",
      "form-action 'self'",
      "base-uri 'none'",
      "object-src 'none'",
      "frame-ancestors 'none'",
    ].join('; '),
  };
}

// A full admin page. The email_off comments stop Cloudflare's Email
// Obfuscation from replacing addresses with "[email protected]": its decoder
// script isn't allowed by the CSP, so they'd never come back.
// `content` is trusted HTML built by the caller (escape
// any stored values first); `script` runs with this response's nonce.
export function adminPage({ title, path, content, script = '', nonce }) {
  const tabs = ADMIN_PAGES.map(p =>
    `<a class="tab" href="${p.path}"${p.path === path ? ' aria-current="page"' : ''}>${p.label}</a>`
  ).join('');
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${escapeHtml(title)} · Sprout AAC admin</title>
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" href="/favicon.png" type="image/png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Lora:wght@400;600;700&family=DM+Sans:wght@300;400;500;600&display=swap" rel="stylesheet">
  <style>${STYLE}</style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="/admin">
        <img src="/sprout-mark.svg" width="28" height="36" alt="">
        <span><span class="brand-name" style="display:block">Sprout</span><span class="brand-badge" style="display:block">AAC</span></span>
        <span class="brand-admin">Admin</span>
      </a>
      <nav class="tabs" aria-label="Admin pages">${tabs}</nav>
      <a class="site-link" href="/">View sproutaac.org</a>
    </div>
  </header>
  <!--email_off-->
  <main>
${content}
  </main>
  <!--/email_off-->
  ${script ? `<script nonce="${nonce}">${script}</script>` : ''}
</body>
</html>`;
  return new Response(html, { headers: adminHeaders(nonce) });
}

// Admin POST endpoints accept only JSON from this site's own pages: the
// browser sends Basic auth automatically, and a cross-site form can't set
// the Origin or a JSON content type.
export function isSameOriginJson(request) {
  const origin = request.headers.get('Origin');
  const type = request.headers.get('Content-Type') || '';
  return origin === new URL(request.url).origin && type.startsWith('application/json');
}
