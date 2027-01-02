// /admin/signups: everyone who joined the waitlist, newest first.

import { escapeHtml, requireAdmin } from '../../lib/security.js';
import { adminPage, formatDate, makeNonce } from '../../lib/admin-layout.js';

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const { results } = await env.DB.prepare(
    `SELECT email, createdAt, betaTester, unsubscribed FROM "WaitlistSignup" ORDER BY createdAt DESC`
  ).all();

  const active = results.filter(r => !r.unsubscribed).length;
  const beta = results.filter(r => r.betaTester && !r.unsubscribed).length;
  const unsubscribed = results.length - active;

  const rows = results.map((r, i) => `
          <tr${r.unsubscribed ? ' class="unsub"' : ''}>
            <td class="num">${results.length - i}</td>
            <td class="email">${escapeHtml(r.email)}${r.betaTester ? '<span class="pill pill-beta">beta</span>' : ''}${r.unsubscribed ? '<span class="pill pill-unsub">unsubscribed</span>' : ''}</td>
            <td class="date">${formatDate(r.createdAt)}</td>
          </tr>`).join('');

  const content = `
    <p class="eyebrow">Admin</p>
    <h1>Waitlist <em>signups</em></h1>
    <p class="subtitle">Everyone who joined at sproutaac.org, newest first. Times are Arizona time.</p>
    <div class="stats">
      <div class="stat"><div class="stat-num">${active}</div><div class="stat-label">Subscribed</div></div>
      <div class="stat"><div class="stat-num">${beta}</div><div class="stat-label">Beta testers</div></div>
      <div class="stat"><div class="stat-num">${unsubscribed}</div><div class="stat-label">Unsubscribed</div></div>
      <div class="stat"><div class="stat-num">${results.length}</div><div class="stat-label">All signups</div></div>
    </div>
    <div class="card table-card">
      <table>
        <thead><tr><th scope="col">#</th><th scope="col">Email</th><th scope="col">Signed up</th></tr></thead>
        <tbody>${results.length ? rows : '<tr><td colspan="3" class="empty">No signups yet.</td></tr>'}
        </tbody>
      </table>
    </div>
    <style>
      .table-card { padding: 0; overflow-x: auto; }
      table { width: 100%; border-collapse: collapse; }
      thead { background: var(--warm); border-bottom: 1.5px solid var(--line); }
      th { padding: 14px 24px; text-align: left; font-size: 11px; font-weight: 600; letter-spacing: 1.5px; text-transform: uppercase; color: var(--muted); }
      tbody tr { border-bottom: 1px solid var(--line); }
      tbody tr:last-child { border-bottom: none; }
      tbody tr:hover { background: var(--cream); }
      td { padding: 14px 24px; font-size: 15px; }
      td.num { color: var(--muted); font-size: 13px; width: 56px; }
      td.email { font-weight: 500; color: var(--forest); word-break: break-all; }
      td.date { color: var(--muted); font-size: 14px; white-space: nowrap; }
      tr.unsub td { opacity: 0.55; }
      .empty { text-align: center; padding: 60px 20px; color: var(--muted); font-style: italic; }
    </style>`;

  return adminPage({ title: 'Signups', path: '/admin/signups', content, nonce: makeNonce() });
}
