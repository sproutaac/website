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
  :root {
    --forest: #0F5C2E; --green: #1A8C45; --fresh: #A8F0C0;
    --cream: #FAF7F2; --line: #E8E3DB; --charcoal: #1A1A1A; --muted: #6B6860;
  }
  body { background: var(--cream); color: var(--charcoal); font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif; font-size: 15px; line-height: 1.6; min-height: 100vh; }
  a { color: var(--green); }

  .topbar { background: var(--forest); }
  .topbar-inner { max-width: 880px; margin: 0 auto; padding: 0 24px; display: flex; align-items: center; gap: 28px; flex-wrap: wrap; }
  .brand { display: flex; align-items: baseline; gap: 8px; padding: 16px 0; text-decoration: none; }
  .brand-name { font-family: 'Lora', Georgia, serif; font-size: 18px; font-weight: 700; color: white; }
  .brand-badge { font-size: 9px; font-weight: 600; letter-spacing: 2px; color: var(--fresh); }
  .brand-admin { font-size: 12px; font-weight: 500; color: rgba(255,255,255,0.6); margin-left: 4px; }
  .tabs { display: flex; gap: 4px; flex-wrap: wrap; }
  .tab { color: rgba(255,255,255,0.75); text-decoration: none; font-size: 14px; font-weight: 500; padding: 18px 12px 15px; border-bottom: 3px solid transparent; transition: color 0.15s, border-color 0.15s; }
  .tab:hover { color: white; }
  .tab[aria-current="page"] { color: white; border-bottom-color: var(--fresh); }
  .site-link { margin-left: auto; color: rgba(255,255,255,0.6); font-size: 13px; text-decoration: none; padding: 16px 0; }
  .site-link:hover { color: white; }

  main { max-width: 880px; margin: 0 auto; padding: 48px 24px 80px; }
  .eyebrow { font-size: 11px; font-weight: 600; letter-spacing: 2.5px; text-transform: uppercase; color: var(--green); margin-bottom: 10px; }
  h1 { font-family: 'Lora', Georgia, serif; font-size: clamp(28px, 4vw, 36px); font-weight: 700; line-height: 1.15; letter-spacing: -0.3px; margin-bottom: 8px; }
  h2 { font-family: 'Lora', Georgia, serif; font-size: 20px; font-weight: 700; margin-bottom: 6px; }
  .subtitle { font-size: 15px; color: var(--muted); margin-bottom: 32px; }
  .subtitle strong { color: var(--green); font-weight: 600; }
  .section-note { font-size: 14px; color: var(--muted); margin-bottom: 20px; }

  .card { background: white; border-radius: 18px; border: 1.5px solid var(--line); padding: 28px; margin-bottom: 20px; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 14px; margin-bottom: 24px; }
  .stat { background: white; border: 1.5px solid var(--line); border-radius: 14px; padding: 16px 20px; }
  .stat-num { font-family: 'Lora', Georgia, serif; font-size: 28px; font-weight: 700; color: var(--forest); line-height: 1.2; }
  .stat-label { font-size: 12px; color: var(--muted); margin-top: 2px; }

  label, .label { display: block; font-size: 12px; font-weight: 600; letter-spacing: 1px; text-transform: uppercase; color: var(--muted); margin-bottom: 8px; }
  .label-note { font-weight: 400; text-transform: none; letter-spacing: 0; }
  input[type=text], input[type=email], input[type=url], textarea { width: 100%; padding: 12px 14px; border: 1.5px solid var(--line); border-radius: 10px; font-size: 15px; font-family: inherit; color: var(--charcoal); background: var(--cream); transition: border-color 0.2s, background 0.2s; outline: none; resize: vertical; }
  input:focus, textarea:focus { border-color: var(--green); background: white; }
  .field { margin-bottom: 20px; }
  .field:last-child { margin-bottom: 0; }
  .hint { font-size: 12px; color: #9A958C; margin-top: 6px; }
  .row { display: flex; gap: 12px; flex-wrap: wrap; }
  .row > .field { flex: 1 1 220px; }

  .btn { display: inline-block; padding: 12px 22px; border-radius: 10px; font-size: 14px; font-weight: 600; cursor: pointer; border: none; transition: background 0.15s, border-color 0.15s, color 0.15s; font-family: inherit; text-decoration: none; }
  .btn-primary { background: var(--forest); color: white; }
  .btn-primary:hover { background: var(--green); }
  .btn-secondary { background: white; color: var(--charcoal); border: 1.5px solid var(--line); }
  .btn-secondary:hover { border-color: var(--green); color: var(--green); }
  .btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .actions { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }

  .notice { padding: 14px 18px; border-radius: 10px; font-size: 14px; font-weight: 500; margin-top: 16px; }
  .notice[hidden] { display: none; }
  .notice-ok { background: #F0FDF4; color: #166534; border: 1.5px solid #86EFAC; }
  .notice-error { background: #FFF1F2; color: #9F1239; border: 1.5px solid #FDA4AF; }
  .notice-warn { background: #FFF8F0; color: #92400E; border: 1.5px solid #F0B429; }

  .pill { display: inline-block; font-size: 10px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; border-radius: 4px; padding: 2px 6px; margin-left: 6px; vertical-align: middle; }
  .pill-beta { background: #EEF2FF; color: #4338CA; }
  .pill-unsub { background: #FEF2F2; color: #B91C1C; }

  @media (max-width: 600px) {
    .site-link { display: none; }
    .topbar-inner { gap: 4px 16px; }
    .brand { padding-bottom: 0; }
    .tab { padding: 10px 10px 9px; }
    .card { padding: 22px 18px; }
  }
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
      "img-src 'self' data:",
      "connect-src 'self'",
      "frame-src 'self'",
      "form-action 'self'",
      "base-uri 'none'",
      "object-src 'none'",
      "frame-ancestors 'none'",
    ].join('; '),
  };
}

// A full admin page. `content` is trusted HTML built by the caller (escape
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
      <a class="brand" href="/admin"><span class="brand-name">Sprout</span><span class="brand-badge">AAC</span><span class="brand-admin">Admin</span></a>
      <nav class="tabs" aria-label="Admin pages">${tabs}</nav>
      <a class="site-link" href="/">sproutaac.org</a>
    </div>
  </header>
  <main>
${content}
  </main>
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
