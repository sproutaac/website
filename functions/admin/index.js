// /admin: the admin home, with the numbers at a glance and links to
// every admin page, so there's one address to remember.

import { escapeHtml, requireAdmin } from '../../lib/security.js';
import { adminPage, formatDate, makeNonce } from '../../lib/admin-layout.js';
import { logTotals, recentLogs } from '../../lib/broadcast-log.js';

const WEEKS = 12;
const DAY = 24 * 60 * 60 * 1000;

// Signups per week for the last WEEKS weeks, oldest first. Weeks end today
// (Arizona time has no daylight saving, so a fixed UTC-7 offset is exact).
function weeklyCounts(dates) {
  const AZ = -7 * 60 * 60 * 1000;
  const now = Date.now();
  const todayEnd = Math.floor((now + AZ) / DAY) * DAY + DAY - AZ;   // next Arizona midnight, in UTC ms
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const end = todayEnd - (WEEKS - 1 - i) * 7 * DAY;
    return { start: end - 7 * DAY, end, count: 0 };
  });
  for (const iso of dates) {
    const t = Date.parse(iso);
    const w = weeks.find(w => t >= w.start && t < w.end);
    if (w) w.count++;
  }
  return weeks;
}

const short = ms => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Phoenix' });

// Single-series column chart, server-rendered: one green, 4px rounded tops
// square at the baseline, a recessive baseline, labels only on the latest
// and busiest weeks, a native tooltip per column, and a table version.
function weeklyChart(weeks) {
  const W = 720, H = 190, top = 24, bottom = 30, left = 8, right = 8;
  const plotH = H - top - bottom;
  const slot = (W - left - right) / weeks.length;
  const barW = Math.min(24, slot - 2);
  const max = Math.max(1, ...weeks.map(w => w.count));
  const peak = weeks.reduce((a, w, i) => (w.count > weeks[a].count ? i : a), 0);
  const last = weeks.length - 1;
  const base = top + plotH;
  const cols = weeks.map((w, i) => {
    const cx = left + slot * i + slot / 2;
    const h = w.count ? Math.max(4, (w.count / max) * plotH) : 0;
    const x = cx - barW / 2, y = base - h, r = Math.min(4, h);
    const label = `${short(w.start)} to ${short(w.end - DAY)}: ${w.count} signup${w.count === 1 ? '' : 's'}`;
    const bar = h ? `<path d="M${x},${base} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${base} Z" fill="#1A8C45"/>` : '';
    const value = (i === last || i === peak) && w.count ? `<text x="${cx}" y="${y - 7}" text-anchor="middle" class="c-val">${w.count}</text>` : '';
    const tick = i % 3 === last % 3 ? `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="c-tick">${short(w.start)}</text>` : '';
    return `<g class="c-col"><title>${label}</title><rect x="${left + slot * i}" y="${top}" width="${slot}" height="${plotH}" fill="transparent"/>${bar}${value}${tick}</g>`;
  }).join('');
  const table = weeks.map(w => `<tr><td>${short(w.start)} to ${short(w.end - DAY)}</td><td>${w.count}</td></tr>`).join('');
  return `
      <svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Signups per week for the last ${WEEKS} weeks">
        <line x1="${left}" x2="${W - right}" y1="${base}" y2="${base}" stroke="#E2D9CC" stroke-width="1"/>
        ${cols}
      </svg>
      <details class="c-table"><summary>Show as a table</summary>
        <table><thead><tr><th scope="col">Week</th><th scope="col">Signups</th></tr></thead><tbody>${table}</tbody></table>
      </details>`;
}

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [stats, recent, dates, logs, totals] = await Promise.all([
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
    env.DB.prepare(`SELECT createdAt FROM "WaitlistSignup" WHERE createdAt >= ?`)
      .bind(new Date(Date.now() - (WEEKS * 7 + 1) * DAY).toISOString()).all(),
    recentLogs(env, 1),
    logTotals(env),
  ]);
  const weeks = weeklyCounts(dates.results.map(r => r.createdAt));
  const lastEmail = logs?.[0];
  const lastEmailLine = logs === null
    ? 'Email history turns on once the <code>0005_broadcast_log</code> migration is run.'
    : lastEmail
      ? `Last email: <strong>${escapeHtml(lastEmail.subject)}</strong>, ${formatDate(lastEmail.createdAt)}, ${lastEmail.sent} of ${lastEmail.total} sent.`
      : 'No waitlist emails sent yet.';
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
      <a class="stat stat-link" href="/admin/broadcast#history-h"><div class="stat-num">${totals ? totals.emails : '&ndash;'}</div><div class="stat-label">Waitlist emails sent</div>${totals ? `<div class="stat-sub">${totals.deliveries} deliver${totals.deliveries === 1 ? 'y' : 'ies'}</div>` : ''}</a>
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
        <p class="tile-note">${lastEmailLine}</p>
        <span class="tile-go">Write an email &rarr;</span>
      </a>
    </div>

    <section class="card">
      <h2>Signups per week</h2>
      <p class="section-note">The last ${WEEKS} weeks. Hover a week for its dates.</p>
      ${weeklyChart(weeks)}
    </section>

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
      .stat-link { text-decoration: none; color: inherit; transition: border-color 0.15s; }
      .stat-link:hover { border-color: var(--mid); }
      .stat-sub { font-size: 12px; color: var(--muted); opacity: 0.8; }
      .tile-note { font-size: 13px !important; background: var(--cream); border-radius: 10px; padding: 8px 12px; }
      .chart { width: 100%; height: auto; display: block; overflow: visible; }
      .c-val { font: 600 11px var(--font-sans); fill: var(--charcoal); }
      .c-tick { font: 500 10px var(--font-sans); fill: var(--muted); }
      .c-col:hover path { fill: #0F5C2E; }
      .c-table { margin-top: 10px; font-size: 14px; }
      .c-table summary { cursor: pointer; color: var(--forest); font-weight: 600; }
      .c-table table { margin-top: 10px; border-collapse: collapse; }
      .c-table td, .c-table th { padding: 4px 18px 4px 0; text-align: left; }
      .c-table th { font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: var(--muted); }
      @media (prefers-reduced-motion: reduce) { .tile, .tile:hover { transition: none; transform: none; } }
    </style>`;

  return adminPage({ title: 'Overview', path: '/admin', content, nonce: makeNonce() });
}
