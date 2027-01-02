// /admin: the admin home, with the numbers at a glance and links to
// every admin page, so there's one address to remember.

import { escapeHtml, requireAdmin } from '../../lib/security.js';
import { adminPage, formatDate, makeNonce } from '../../lib/admin-layout.js';

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [stats, recent] = await Promise.all([
    env.DB.prepare(
      `SELECT SUM(unsubscribed = 0) AS active,
              SUM(unsubscribed = 0 AND betaTester = 1) AS beta,
              SUM(createdAt >= ?) AS week,
              COUNT(*) AS total
         FROM "WaitlistSignup"`
    ).bind(weekAgo).first(),
    env.DB.prepare(
      `SELECT email, createdAt, betaTester, unsubscribed FROM "WaitlistSignup" ORDER BY createdAt DESC LIMIT 5`
    ).all(),
  ]);
  const n = v => v ?? 0;

  const recentRows = recent.results.map(r => `
        <li><span class="r-email">${escapeHtml(r.email)}${r.betaTester ? '<span class="pill pill-beta">beta</span>' : ''}${r.unsubscribed ? '<span class="pill pill-unsub">unsubscribed</span>' : ''}</span><span class="r-date">${formatDate(r.createdAt)}</span></li>`).join('');

  const content = `
    <p class="eyebrow">Admin</p>
    <h1>Sprout at a <em>glance</em></h1>
    <p class="subtitle">Everything for sproutaac.org in one place. Bookmark this page: <strong>sproutaac.org/admin</strong></p>

    <div class="stats">
      <div class="stat"><div class="stat-num">${n(stats.active)}</div><div class="stat-label">On the waitlist</div></div>
      <div class="stat"><div class="stat-num">${n(stats.beta)}</div><div class="stat-label">Beta testers</div></div>
      <div class="stat"><div class="stat-num">${n(stats.week)}</div><div class="stat-label">Joined this week</div></div>
      <div class="stat"><div class="stat-num">${n(stats.total)}</div><div class="stat-label">All signups</div></div>
    </div>

    <div class="tiles">
      <a class="tile" href="/admin/signups">
        <h2>Signups</h2>
        <p>Everyone who joined the waitlist, who wants to beta test, and who unsubscribed.</p>
        <span class="tile-go">Open signups &rarr;</span>
      </a>
      <a class="tile" href="/admin/broadcast">
        <h2>Email</h2>
        <p>Write to the waitlist or just the beta testers, or send a test to any address.</p>
        <span class="tile-go">Write an email &rarr;</span>
      </a>
    </div>

    <section class="card">
      <h2>Latest signups</h2>
      ${recent.results.length ? `<ul class="recent">${recentRows}</ul>` : '<p class="section-note">No signups yet.</p>'}
      <a href="/admin/signups" class="see-all">See all signups</a>
    </section>

    <style>
      .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin-bottom: 20px; }
      .tile { display: block; background: white; border: 1.5px solid var(--line); border-radius: 20px; padding: 28px; text-decoration: none; color: var(--charcoal); transition: border-color 0.15s, transform 0.15s; }
      .tile:hover { border-color: var(--mid); transform: translateY(-2px); box-shadow: 0 8px 24px rgba(15, 92, 46, 0.08); }
      .tile p { color: var(--muted); font-size: 15px; margin-bottom: 16px; }
      .tile-go { color: var(--forest); font-weight: 600; font-size: 14px; }
      .recent { list-style: none; margin: 10px 0 16px; }
      .recent li { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 12px 0; border-bottom: 1px solid var(--line); font-size: 15px; }
      .recent li:last-child { border-bottom: none; }
      .r-email { font-weight: 500; color: var(--forest); word-break: break-all; }
      .r-date { color: var(--muted); font-size: 13px; }
      .see-all { font-size: 14px; font-weight: 600; }
      @media (prefers-reduced-motion: reduce) { .tile, .tile:hover { transition: none; transform: none; } }
    </style>`;

  return adminPage({ title: 'Overview', path: '/admin', content, nonce: makeNonce() });
}
