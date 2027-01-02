// /admin/signups: everyone who joined the waitlist, newest first, with
// search, filters, a CSV download, and per-person actions (resubscribe,
// unsubscribe, beta tester on/off, delete). Every action asks first.

import { escapeHtml, isValidEmail, requireAdmin } from '../../lib/security.js';
import { adminPage, formatDate, isSameOriginJson, makeNonce } from '../../lib/admin-layout.js';

// A spreadsheet treats a cell starting with = + - @ as a formula, so those
// get a leading apostrophe (emails may legally start with + - =)
function csvCell(value) {
  let v = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

async function allSignups(env) {
  const { results } = await env.DB.prepare(
    `SELECT email, createdAt, betaTester, unsubscribed FROM "WaitlistSignup" ORDER BY createdAt DESC`
  ).all();
  return results;
}

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const results = await allSignups(env);

  if (new URL(request.url).searchParams.get('format') === 'csv') {
    const lines = ['email,signed_up,beta_tester,subscribed'].concat(results.map(r =>
      [r.email, r.createdAt, r.betaTester ? 'yes' : 'no', r.unsubscribed ? 'no' : 'yes'].map(csvCell).join(',')));
    const day = new Date().toISOString().slice(0, 10);
    return new Response(lines.join('\r\n') + '\r\n', {
      headers: {
        'Content-Type': 'text/csv;charset=UTF-8',
        'Content-Disposition': `attachment; filename="sprout-waitlist-${day}.csv"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex',
      },
    });
  }

  const active = results.filter(r => !r.unsubscribed).length;
  const beta = results.filter(r => r.betaTester && !r.unsubscribed).length;
  const unsubscribed = results.length - active;

  const rows = results.map((r, i) => {
    const email = escapeHtml(r.email);
    return `
          <tr data-email="${email}" data-beta="${r.betaTester ? 1 : 0}" data-unsub="${r.unsubscribed ? 1 : 0}"${r.unsubscribed ? ' class="unsub"' : ''}>
            <td class="num">${results.length - i}</td>
            <td class="email">${email}${r.betaTester ? '<span class="pill pill-beta">beta</span>' : ''}${r.unsubscribed ? '<span class="pill pill-unsub">unsubscribed</span>' : ''}</td>
            <td class="date">${formatDate(r.createdAt)}</td>
            <td class="act">
              <details class="menu">
                <summary class="menu-btn" aria-label="Actions for ${email}">Actions</summary>
                <div class="menu-list">
                  ${r.unsubscribed
                    ? '<button type="button" data-action="resubscribe">Resubscribe</button>'
                    : '<button type="button" data-action="unsubscribe">Unsubscribe</button>'}
                  ${r.betaTester
                    ? '<button type="button" data-action="beta-off">Not a beta tester</button>'
                    : '<button type="button" data-action="beta-on">Make a beta tester</button>'}
                  <button type="button" data-action="delete" class="danger">Delete</button>
                </div>
              </details>
            </td>
          </tr>`;
  }).join('');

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

    <div class="toolbar">
      <input type="search" id="search" placeholder="Search emails" aria-label="Search emails" autocomplete="off">
      <div class="filters" role="group" aria-label="Show">
        <button type="button" class="filter" data-filter="all" aria-pressed="true">All</button>
        <button type="button" class="filter" data-filter="subscribed" aria-pressed="false">Subscribed</button>
        <button type="button" class="filter" data-filter="beta" aria-pressed="false">Beta testers</button>
        <button type="button" class="filter" data-filter="unsub" aria-pressed="false">Unsubscribed</button>
      </div>
      <a class="btn btn-secondary csv" href="/admin/signups?format=csv" download>Download CSV</a>
    </div>
    <p class="hint" id="shown" aria-live="polite"></p>

    <div class="card table-card">
      <table>
        <thead><tr><th scope="col">#</th><th scope="col">Email</th><th scope="col">Signed up</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
        <tbody id="rows">${results.length ? rows : '<tr><td colspan="4" class="empty">No signups yet.</td></tr>'}
        </tbody>
      </table>
      <p class="empty" id="no-match" hidden>No one matches.</p>
    </div>

    <dialog id="confirm" aria-labelledby="confirm-title">
      <h2 id="confirm-title"></h2>
      <p id="confirm-text"></p>
      <p class="notice notice-error" id="confirm-error" hidden></p>
      <div class="actions">
        <button type="button" class="btn btn-primary" id="confirm-yes"></button>
        <button type="button" class="btn btn-secondary" id="confirm-no">Cancel</button>
      </div>
    </dialog>

    <style>
      .toolbar { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; margin-bottom: 8px; }
      #search { flex: 1 1 220px; padding: 11px 16px; border: 1.5px solid var(--line); border-radius: 12px; font: inherit; font-size: 15px; background: white; outline: none; }
      #search:focus { border-color: var(--green); box-shadow: 0 0 0 3px rgba(61, 196, 106, 0.15); }
      .filters { display: flex; gap: 6px; flex-wrap: wrap; }
      .filter { font: inherit; font-size: 14px; font-weight: 500; color: var(--forest); background: white; border: 1.5px solid var(--line); border-radius: 30px; padding: 7px 14px; cursor: pointer; }
      .filter:hover { border-color: var(--green); }
      .filter[aria-pressed="true"] { background: var(--forest); border-color: var(--forest); color: white; }
      .csv { padding: 10px 18px; font-size: 14px; }
      #shown { margin: 0 0 14px; }
      .table-card { padding: 0; overflow: visible; }
      table { width: 100%; border-collapse: collapse; }
      thead { background: var(--warm); }
      thead th:first-child { border-top-left-radius: 18px; }
      thead th:last-child { border-top-right-radius: 18px; }
      th { padding: 14px 24px; text-align: left; font-size: 11px; font-weight: 600; letter-spacing: 1.5px; text-transform: uppercase; color: var(--muted); border-bottom: 1.5px solid var(--line); }
      tbody tr { border-bottom: 1px solid var(--line); }
      tbody tr:last-child { border-bottom: none; }
      tbody tr:hover { background: var(--cream); }
      td { padding: 12px 24px; font-size: 15px; }
      td.num { color: var(--muted); font-size: 13px; width: 56px; }
      td.email { font-weight: 500; color: var(--forest); word-break: break-all; }
      td.date { color: var(--muted); font-size: 14px; white-space: nowrap; }
      td.act { width: 1%; text-align: right; }
      tr.unsub td.email, tr.unsub td.date, tr.unsub td.num { opacity: 0.55; }
      .empty { text-align: center; padding: 48px 20px; color: var(--muted); font-style: italic; }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
      .menu { position: relative; display: inline-block; }
      .menu-btn { list-style: none; cursor: pointer; font-size: 13px; font-weight: 600; color: var(--forest); border: 1.5px solid var(--line); border-radius: 30px; padding: 5px 12px; background: white; user-select: none; }
      .menu-btn::-webkit-details-marker { display: none; }
      .menu[open] .menu-btn, .menu-btn:hover { border-color: var(--green); }
      .menu-list { position: absolute; right: 0; top: calc(100% + 6px); z-index: 20; min-width: 200px; background: white; border: 1.5px solid var(--line); border-radius: 14px; padding: 6px; box-shadow: 0 12px 32px rgba(28, 28, 26, 0.12); text-align: left; }
      .menu-list button { display: block; width: 100%; text-align: left; font: inherit; font-size: 14px; color: var(--charcoal); background: none; border: 0; border-radius: 9px; padding: 9px 12px; cursor: pointer; }
      .menu-list button:hover, .menu-list button:focus-visible { background: var(--cream); outline: none; }
      .menu-list .danger { color: #9B2C1F; }
      dialog { margin: auto; border: 1.5px solid var(--line); border-radius: 20px; padding: 28px; max-width: 440px; width: calc(100% - 40px); color: var(--charcoal); box-shadow: 0 24px 64px rgba(28, 28, 26, 0.18); }
      dialog::backdrop { background: rgba(28, 28, 26, 0.35); }
      dialog p { color: var(--muted); margin: 8px 0 22px; }
      .btn-danger { background: #9B2C1F !important; }
      .btn-danger:hover:not(:disabled) { background: #7F2318 !important; box-shadow: none !important; }
      @media (max-width: 700px) { td.date, th:nth-child(3) { display: none; } td, th { padding-left: 16px; padding-right: 16px; } }
    </style>`;

  const script = `
  (() => {
    const $ = id => document.getElementById(id);
    const rows = [...document.querySelectorAll('#rows tr[data-email]')];
    let filter = 'all';

    function apply() {
      const q = $('search').value.trim().toLowerCase();
      let shown = 0;
      rows.forEach(r => {
        const d = r.dataset;
        const ok = (!q || d.email.includes(q)) && (
          filter === 'all' ||
          (filter === 'subscribed' && d.unsub === '0') ||
          (filter === 'beta' && d.beta === '1' && d.unsub === '0') ||
          (filter === 'unsub' && d.unsub === '1'));
        r.hidden = !ok;
        if (ok) shown++;
      });
      $('no-match').hidden = shown > 0 || rows.length === 0;
      $('shown').textContent = shown === rows.length ? '' : 'Showing ' + shown + ' of ' + rows.length;
    }
    $('search').addEventListener('input', apply);
    document.querySelectorAll('.filter').forEach(b => b.addEventListener('click', () => {
      filter = b.dataset.filter;
      document.querySelectorAll('.filter').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      apply();
    }));

    // Close other open menus, and menus on a click outside
    document.addEventListener('click', e => {
      document.querySelectorAll('details.menu[open]').forEach(m => { if (!m.contains(e.target)) m.open = false; });
    });

    const COPY = {
      'resubscribe': e => ['Resubscribe ' + e + '?', 'They\\u2019ll get waitlist emails again. Only do this if they asked to be added back.', 'Resubscribe'],
      'unsubscribe': e => ['Unsubscribe ' + e + '?', 'They won\\u2019t get waitlist emails. They stay on the list, and you can resubscribe them later.', 'Unsubscribe'],
      'beta-on': e => ['Make ' + e + ' a beta tester?', 'They\\u2019ll be included when you email beta testers only.', 'Make a beta tester'],
      'beta-off': e => ['Stop treating ' + e + ' as a beta tester?', 'They won\\u2019t get beta tester emails. They stay on the waitlist.', 'Not a beta tester'],
      'delete': e => ['Delete ' + e + '?', 'This removes them from the waitlist completely. It can\\u2019t be undone. Use this when someone asks for their data to be deleted.', 'Delete'],
    };
    let pending = null;
    document.querySelectorAll('.menu-list button').forEach(b => b.addEventListener('click', () => {
      const row = b.closest('tr');
      b.closest('details').open = false;
      pending = { action: b.dataset.action, email: row.dataset.email };
      const [title, text, yes] = COPY[pending.action](pending.email);
      $('confirm-title').textContent = title;
      $('confirm-text').textContent = text;
      $('confirm-yes').textContent = yes;
      $('confirm-yes').classList.toggle('btn-danger', pending.action === 'delete');
      $('confirm-error').hidden = true;
      $('confirm').showModal();
    }));
    $('confirm-no').addEventListener('click', () => $('confirm').close());
    $('confirm-yes').addEventListener('click', async () => {
      const btn = $('confirm-yes');
      btn.disabled = true;
      try {
        const res = await fetch('/admin/signups', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(pending),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'That didn\\u2019t work (' + res.status + ').');
        location.reload();
      } catch (err) {
        $('confirm-error').textContent = err.message;
        $('confirm-error').hidden = false;
        btn.disabled = false;
      }
    });
    apply();
  })();`;

  return adminPage({ title: 'Signups', path: '/admin/signups', content, script, nonce: makeNonce() });
}

const ACTIONS = {
  'resubscribe': `UPDATE "WaitlistSignup" SET unsubscribed = 0 WHERE email = ?`,
  'unsubscribe': `UPDATE "WaitlistSignup" SET unsubscribed = 1 WHERE email = ?`,
  'beta-on': `UPDATE "WaitlistSignup" SET betaTester = 1 WHERE email = ?`,
  'beta-off': `UPDATE "WaitlistSignup" SET betaTester = 0 WHERE email = ?`,
  'delete': `DELETE FROM "WaitlistSignup" WHERE email = ?`,
};

export async function onRequestPost({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!isSameOriginJson(request)) return Response.json({ error: 'Forbidden' }, { status: 403 });

  let payload;
  try { payload = await request.json(); } catch {
    return Response.json({ error: 'Invalid request' }, { status: 400 });
  }
  const sql = ACTIONS[payload.action];
  const email = String(payload.email || '').trim().toLowerCase();
  if (!sql) return Response.json({ error: 'Unknown action' }, { status: 400 });
  if (!isValidEmail(email)) return Response.json({ error: 'Invalid email' }, { status: 400 });

  const result = await env.DB.prepare(sql).bind(email).run();
  if (!result.meta?.changes) return Response.json({ error: 'No signup with that email.' }, { status: 404 });
  return Response.json({ ok: true });
}
