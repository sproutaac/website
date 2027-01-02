// /admin/broadcast: write one email to the waitlist, preview it, send a
// test to any address, then send it to everyone or only beta testers.
//
// The browser sends in small batches (SEND_BATCH per request) so each
// request stays well inside Cloudflare's per-request limits, shows progress,
// and lists anyone who didn't get it, with a retry for just them. Each send
// carries an idempotency key made from the email's content and the
// recipient, so Resend never delivers the same email to one person twice
// in 24 hours, even if a batch is retried after a dropped connection.

import { escapeHtml, isValidEmail, makeUnsubToken, requireAdmin } from '../../lib/security.js';
import { adminPage, isSameOriginJson, makeNonce } from '../../lib/admin-layout.js';
import { SAMPLE_DRAFT, buildEmailHtml, buildEmailText, checkDraft, pickDraft } from '../../lib/broadcast-email.js';
import { addSent, createLog, getLog, recentLogs, setFailed } from '../../lib/broadcast-log.js';
import { formatDate } from '../../lib/admin-layout.js';

const FROM = 'Sprout AAC <hello@sproutaac.org>';
const SEND_BATCH = 10;          // recipients per request from the page
const SEND_GAP_MS = 250;        // about 4 a second; Resend allows 10
const AUDIENCES = {
  all: `SELECT email FROM "WaitlistSignup" WHERE unsubscribed = 0 ORDER BY createdAt`,
  beta: `SELECT email FROM "WaitlistSignup" WHERE unsubscribed = 0 AND betaTester = 1 ORDER BY createdAt`,
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function unsubLinkFor(email, env) {
  const token = await makeUnsubToken(email, env);
  return `https://sproutaac.org/api/unsubscribe?email=${encodeURIComponent(email)}&token=${token}`;
}

// Sends one email through Resend, waiting and retrying when it says to slow
// down. Returns null on success or a short reason on failure.
async function sendOne(env, { to, subject, draft, idempotencyKey, listHeaders }) {
  const unsub = await unsubLinkFor(to, env);
  const body = {
    from: FROM,
    to,
    subject,
    html: buildEmailHtml(draft, unsub),
    text: buildEmailText(draft, unsub),
  };
  // A unique X-Entity-Ref-ID stops Gmail grouping emails with similar
  // subjects (a test and the real send) into one conversation. Real sends
  // derive it from the idempotency key, since a retry must be byte-for-byte
  // the same request; tests get a fresh one each time.
  body.headers = { 'X-Entity-Ref-ID': idempotencyKey ? (await sha256Hex(idempotencyKey)).slice(0, 32) : crypto.randomUUID() };
  if (listHeaders) {
    body.headers['List-Unsubscribe'] = `<${unsub}>`;
    body.headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
  }
  const headers = { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  const api = (env.RESEND_API_URL || 'https://api.resend.com').replace(/\/$/, '');
  for (let attempt = 0; attempt < 3; attempt++) {
    let res;
    try {
      res = await fetch(`${api}/emails`, { method: 'POST', headers, body: JSON.stringify(body) });
    } catch {
      if (attempt < 2) { await sleep(1000); continue; }
      return 'Couldn\u2019t reach Resend';
    }
    if (res.ok) return null;
    let message = '';
    try { message = (await res.json()).message || ''; } catch { /* not JSON */ }
    // Too fast, or the same send still in progress: wait and try again
    if ((res.status === 429 || /concurrent/i.test(message)) && attempt < 2) {
      const wait = Number(res.headers.get('retry-after'));
      await sleep(Math.min(Math.max(Number.isFinite(wait) ? wait : 1, 1), 5) * 1000);
      continue;
    }
    if (res.status >= 500 && attempt < 2) { await sleep(1000); continue; }
    return (message || `Resend error ${res.status}`).slice(0, 200);
  }
  return 'Resend kept asking to slow down';
}

async function audienceEmails(env, audience) {
  const sql = AUDIENCES[audience];
  if (!sql) return null;
  const { results } = await env.DB.prepare(sql).all();
  return results.map(r => r.email.toLowerCase());
}

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const counts = await env.DB.prepare(
    `SELECT SUM(unsubscribed = 0) AS everyone, SUM(unsubscribed = 0 AND betaTester = 1) AS beta FROM "WaitlistSignup"`
  ).first();
  const everyone = counts?.everyone ?? 0;
  const beta = counts?.beta ?? 0;
  const me = env.NOTIFICATION_EMAIL || '';
  const logs = await recentLogs(env);
  const groupName = { all: 'Everyone', beta: 'Beta testers' };
  const history = logs === null
    ? '<p class="section-note">History turns on once the <code>0005_broadcast_log</code> migration has been run on the live database.</p>'
    : logs.length
      ? `<ul class="history">${logs.map(l => `
          <li>
            <button type="button" class="h-open" data-log="${escapeHtml(l.id)}" data-subject="${escapeHtml(l.subject)}" data-meta="${escapeHtml(`${formatDate(l.createdAt)} \u00b7 ${groupName[l.audience] || l.audience} \u00b7 ${l.sent} of ${l.total} sent`)}"><span class="h-subject">${escapeHtml(l.subject)}</span></button>
            <span class="h-meta">${formatDate(l.createdAt)} &middot; ${groupName[l.audience] || escapeHtml(l.audience)} &middot; ${l.sent} of ${l.total} sent${l.failed ? ` &middot; <span class="h-failed">${l.failed} didn\u2019t get it</span>` : ''}</span>
          </li>`).join('')}</ul>`
      : '<p class="section-note">Nothing sent yet. Tests aren\u2019t listed here.</p>';
  const people = n => `${n} ${n === 1 ? 'person' : 'people'}`;

  const content = `
    <p class="eyebrow">Admin</p>
    <h1>Email the <em>waitlist</em></h1>
    <p class="subtitle">Sent from <strong>Sprout AAC &lt;hello@sproutaac.org&gt;</strong> in the Sprout design, each with its own unsubscribe link.</p>

    <form id="draft" class="card" novalidate>
      <h2>1. Write it</h2>
      <p class="section-note">The preview below updates as you type.</p>
      <div class="field">
        <label for="subject">Subject line</label>
        <input type="text" id="subject" maxlength="200" placeholder="Sprout AAC v0.3 is here">
      </div>
      <div class="field">
        <label for="previewText">Preview text <span class="label-note">(shown in the inbox before opening)</span></label>
        <input type="text" id="previewText" maxlength="150" placeholder="Share boards with your child's therapist">
        <p class="hint">Keep it under 90 characters.</p>
      </div>
      <div class="field">
        <label for="heading">Heading</label>
        <input type="text" id="heading" maxlength="120" placeholder="Boards you can share">
      </div>
      <div class="field">
        <label for="body">Message</label>
        <textarea id="body" rows="9" placeholder="Write your message here. Leave a blank line between paragraphs."></textarea>
        <p class="hint">A blank line starts a new paragraph. Start lines with "- " for a bulleted list.</p>
      </div>
      <p class="label">Button <span class="label-note">(optional)</span></p>
      <div class="row">
        <div class="field">
          <label for="ctaLabel" class="label-note" style="text-transform:none;letter-spacing:0">Label</label>
          <input type="text" id="ctaLabel" maxlength="60" placeholder="Download for Mac">
        </div>
        <div class="field">
          <label for="ctaUrl" class="label-note" style="text-transform:none;letter-spacing:0">Link</label>
          <input type="url" id="ctaUrl" placeholder="https://sproutaac.org">
        </div>
      </div>
      <p class="hint" id="draft-saved" aria-live="polite"></p>
    </form>

    <section class="card" aria-labelledby="preview-h">
      <h2 id="preview-h">2. Preview</h2>
      <p class="section-note">Exactly what people will get. Until you write something, it shows the sample test email.</p>
      <iframe id="preview" title="Email preview" sandbox="" style="width:100%;height:620px;border:1.5px solid var(--line);border-radius:16px;background:#FAF7F2"></iframe>
    </section>

    <section class="card" aria-labelledby="test-h">
      <h2 id="test-h">3. Send a test</h2>
      <p class="section-note">Send this email to any address to check it arrives and looks right. Tests have "[TEST]" in the subject. If you haven't written anything yet, it sends a short sample.</p>
      <div class="row" style="align-items:flex-end">
        <div class="field" style="margin-bottom:0">
          <label for="test-to">Send a test to</label>
          <input type="email" id="test-to" value="${escapeHtml(me)}" placeholder="you@example.com" autocomplete="email">
        </div>
        <div><button type="button" class="btn btn-secondary" id="test-btn">Send test</button></div>
      </div>
      <div class="notice" id="test-result" role="status" hidden></div>
    </section>

    <section class="card" aria-labelledby="send-h">
      <h2 id="send-h">4. Send to the waitlist</h2>
      <p class="section-note">Only people who haven't unsubscribed get it.</p>
      <fieldset style="border:0;margin-bottom:20px">
        <legend class="label">Who gets it</legend>
        <label class="choice"><input type="radio" name="audience" value="all" checked> Everyone on the waitlist <span class="count">(${people(everyone)})</span></label>
        <label class="choice"><input type="radio" name="audience" value="beta"${beta ? '' : ' disabled'}> Beta testers only <span class="count">(${people(beta)})</span></label>
      </fieldset>
      <div class="actions">
        <button type="button" class="btn btn-primary" id="send-btn">Send to <span id="send-count">${people(everyone)}</span></button>
      </div>
      <div class="notice notice-warn" id="confirm" hidden>
        <p style="margin-bottom:12px">This sends "<span id="confirm-subject"></span>" to <strong id="confirm-count"></strong>. It can't be undone. Type <strong>SEND</strong> to confirm.</p>
        <input type="text" id="confirm-input" placeholder="Type SEND" autocomplete="off" style="margin-bottom:12px;background:white">
        <div class="actions">
          <button type="button" class="btn btn-primary" id="confirm-btn" disabled>Send now</button>
          <button type="button" class="btn btn-secondary" id="cancel-btn">Cancel</button>
        </div>
      </div>
      <div id="progress" hidden style="margin-top:20px">
        <div style="height:8px;background:var(--line);border-radius:4px;overflow:hidden"><div id="bar" style="height:100%;width:0;background:var(--green);transition:width 0.3s"></div></div>
        <p class="hint" id="progress-text" aria-live="polite" style="margin-top:8px"></p>
      </div>
      <div class="notice" id="send-result" role="status" hidden></div>
    </section>

    <section class="card" aria-labelledby="history-h">
      <h2 id="history-h">Sent emails</h2>
      <p class="section-note">Every waitlist email sent from this page, newest first. Click one to see it.</p>
      ${history}
    </section>

    <dialog id="viewer" aria-labelledby="v-title">
      <h2 id="v-title"></h2>
      <p class="v-meta" id="v-meta"></p>
      <iframe id="v-frame" title="The email as sent" sandbox=""></iframe>
      <p class="notice notice-warn" id="v-missing" hidden>This email was sent before full emails were saved, so only its subject and counts are in the history.</p>
      <div class="actions">
        <button type="button" class="btn btn-primary" id="v-reuse">Use as a new draft</button>
        <button type="button" class="btn btn-secondary" id="v-close">Close</button>
      </div>
    </dialog>

    <style>
      .history { list-style: none; }
      .history li { display: flex; flex-direction: column; gap: 2px; padding: 12px 0; border-bottom: 1px solid var(--line); }
      .history li:last-child { border-bottom: none; }
      .h-subject { font-weight: 600; color: var(--forest); }
      .h-open { all: unset; cursor: pointer; align-self: flex-start; }
      .h-open:hover .h-subject, .h-open:focus-visible .h-subject { text-decoration: underline; text-underline-offset: 3px; }
      .h-open:focus-visible { outline: 2px solid var(--green); outline-offset: 3px; border-radius: 4px; }
      #viewer { margin: auto; border: 1.5px solid var(--line); border-radius: 20px; padding: 24px; width: min(760px, calc(100% - 32px)); max-height: calc(100vh - 48px); box-shadow: 0 24px 64px rgba(28,28,26,0.18); color: var(--charcoal); }
      #viewer::backdrop { background: rgba(28, 28, 26, 0.35); }
      #viewer iframe { width: 100%; height: 60vh; border: 1.5px solid var(--line); border-radius: 14px; background: #FAF7F2; margin: 14px 0 18px; }
      #viewer .v-meta { color: var(--muted); font-size: 14px; }
      .h-meta { font-size: 14px; color: var(--muted); }
      .h-failed { color: #9B2C1F; }
      .choice { display: flex; align-items: center; gap: 10px; font-size: 16px; font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--charcoal); margin: 0 0 10px; cursor: pointer; }
      .choice input { width: 18px; height: 18px; accent-color: var(--forest); }
      .choice input:disabled + * , .choice:has(input:disabled) { opacity: 0.5; cursor: not-allowed; }
      .count { color: var(--muted); font-weight: 400; }
      .failed-list { margin: 10px 0 12px 18px; font-weight: 400; }
    </style>`;

  const script = `
  (() => {
    const counts = { all: ${everyone}, beta: ${beta} };
    const people = n => n + (n === 1 ? ' person' : ' people');
    const $ = id => document.getElementById(id);
    const fields = ['subject', 'previewText', 'heading', 'body', 'ctaLabel', 'ctaUrl'];
    const STORE = 'sprout-admin-draft';

    // Keep the draft if the tab is closed or reloaded
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
      fields.forEach(f => { if (saved[f]) $(f).value = saved[f]; });
      if (fields.some(f => saved[f])) $('draft-saved').textContent = 'Your last draft was restored.';
    } catch {}
    const draft = () => Object.fromEntries(fields.map(f => [f, $(f).value]));

    async function post(body) {
      const res = await fetch('/admin/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      let data = {};
      try { data = await res.json(); } catch {}
      if (!res.ok) throw new Error(data.error || 'Something went wrong (' + res.status + ').');
      return data;
    }
    function show(el, kind, html) {
      el.className = 'notice notice-' + kind;
      el.innerHTML = html;
      el.hidden = false;
    }
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // Preview
    let previewTimer, lastPreview = '';
    async function refreshPreview() {
      const d = draft();
      const key = JSON.stringify(d);
      if (key === lastPreview) return;
      lastPreview = key;
      try {
        const { html } = await post({ action: 'preview', ...d });
        $('preview').srcdoc = html;
      } catch {}
    }
    $('draft').addEventListener('input', () => {
      try { localStorage.setItem(STORE, JSON.stringify(draft())); } catch {}
      $('draft-saved').textContent = 'Draft saved on this computer.';
      clearTimeout(previewTimer);
      previewTimer = setTimeout(refreshPreview, 400);
    });
    refreshPreview();

    // Test
    $('test-btn').addEventListener('click', async () => {
      const btn = $('test-btn');
      const to = $('test-to').value.trim();
      btn.disabled = true; btn.textContent = 'Sending…';
      try {
        const data = await post({ action: 'test', to, ...draft() });
        show($('test-result'), 'ok', 'Test sent to ' + esc(data.to) + (data.sample ? ' (the sample, since nothing is written yet)' : '') + '. It can take a minute to arrive; check spam too.');
      } catch (e) {
        show($('test-result'), 'error', esc(e.message));
      } finally {
        btn.disabled = false; btn.textContent = 'Send test';
      }
    });

    // Send
    const audience = () => document.querySelector('input[name=audience]:checked').value;
    document.querySelectorAll('input[name=audience]').forEach(r => r.addEventListener('change', () => {
      $('send-count').textContent = people(counts[audience()]);
      hideConfirm();
    }));
    function hideConfirm() {
      $('confirm').hidden = true;
      $('confirm-input').value = '';
      $('confirm-btn').disabled = true;
    }
    $('send-btn').addEventListener('click', async () => {
      $('send-result').hidden = true;
      try {
        await post({ action: 'check', ...draft() });
      } catch (e) {
        return show($('send-result'), 'error', esc(e.message));
      }
      $('confirm-subject').textContent = $('subject').value.trim();
      $('confirm-count').textContent = people(counts[audience()]);
      $('confirm').hidden = false;
      $('confirm-input').focus();
    });
    $('cancel-btn').addEventListener('click', hideConfirm);
    $('confirm-input').addEventListener('input', e => { $('confirm-btn').disabled = e.target.value.trim() !== 'SEND'; });

    let sending = false;
    window.addEventListener('beforeunload', e => { if (sending) { e.preventDefault(); e.returnValue = ''; } });

    function lock(on) {
      sending = on;
      document.querySelectorAll('#draft input, #draft textarea, input[name=audience], #send-btn, #test-btn').forEach(el => { el.disabled = on || (el.name === 'audience' && counts[el.value] === 0); });
    }

    // History: open a sent email, and reuse it as a draft
    let viewing = null;
    document.querySelectorAll('.h-open').forEach(btn => btn.addEventListener('click', async () => {
      $('v-title').textContent = btn.dataset.subject;
      $('v-meta').textContent = btn.dataset.meta;
      $('v-frame').srcdoc = '';
      $('v-frame').hidden = false;
      $('v-missing').hidden = true;
      $('v-reuse').hidden = true;
      $('viewer').showModal();
      try {
        const r = await post({ action: 'view', logId: btn.dataset.log });
        if (r.missing) { $('v-frame').hidden = true; $('v-missing').hidden = false; return; }
        viewing = r.draft;
        $('v-frame').srcdoc = r.html;
        $('v-reuse').hidden = false;
      } catch (e) {
        $('v-frame').hidden = true;
        $('v-missing').textContent = e.message;
        $('v-missing').hidden = false;
      }
    }));
    $('v-close').addEventListener('click', () => $('viewer').close());
    $('v-reuse').addEventListener('click', () => {
      if (!viewing) return;
      const hasDraft = fields.some(f => $(f).value.trim());
      if (hasDraft && !confirm('Replace what you\u2019ve written with this email?')) return;
      fields.forEach(f => { $(f).value = viewing[f] || ''; });
      try { localStorage.setItem(STORE, JSON.stringify(draft())); } catch {}
      $('draft-saved').textContent = 'Loaded from the history. Edit it, then send a test.';
      $('viewer').close();
      refreshPreview();
      $('draft').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    let logId = null;
    async function sendTo(emails, d, aud) {
      const sent = [], failed = [], skipped = [];
      const total = emails.length;
      $('progress').hidden = false;
      const tick = () => {
        const done = sent.length + failed.length + skipped.length;
        $('bar').style.width = (total ? Math.round(done / total * 100) : 100) + '%';
        $('progress-text').textContent = 'Sent ' + sent.length + ' of ' + total + (failed.length ? ', ' + failed.length + ' failed' : '') + '. Keep this tab open.';
      };
      tick();
      for (let i = 0; i < emails.length; i += ${SEND_BATCH}) {
        const batch = emails.slice(i, i + ${SEND_BATCH});
        try {
          const r = await post({ action: 'send', audience: aud, emails: batch, logId, ...d });
          sent.push(...r.sent);
          failed.push(...r.failed);
          skipped.push(...r.skipped);
        } catch (e) {
          batch.forEach(email => failed.push({ email, error: e.message + ' (retrying is safe; nobody gets it twice)' }));
        }
        tick();
      }
      try { await post({ action: 'finish', logId, failed: failed.length }); } catch {}
      $('progress-text').textContent = 'Done: sent ' + sent.length + ' of ' + total + (failed.length ? ', ' + failed.length + ' failed' : '') + '.';
      return { sent, failed, skipped };
    }

    function showResult(res, d, aud) {
      const total = res.sent.length + res.failed.length;
      const skippedNote = res.skipped.length ? ' Skipped ' + people(res.skipped.length) + ' who unsubscribed while it was sending.' : '';
      if (!res.failed.length) {
        show($('send-result'), 'ok', 'Sent to ' + (res.skipped.length ? '' : 'all ') + people(res.sent.length) + '.' + skippedNote);
        return;
      }
      show($('send-result'), 'error',
        'Sent to ' + res.sent.length + ' of ' + total + '.' + skippedNote + ' These didn\\u2019t get it:' +
        '<ul class="failed-list">' + res.failed.map(f => '<li>' + esc(f.email) + ': ' + esc(f.error) + '</li>').join('') + '</ul>' +
        '<button type="button" class="btn btn-primary" id="retry-btn">' + (res.failed.length === 1 ? 'Try this one again' : 'Try these ' + res.failed.length + ' again') + '</button>');
      $('retry-btn').addEventListener('click', async () => {
        lock(true);
        $('send-result').hidden = true;
        const again = await sendTo(res.failed.map(f => f.email), d, aud);
        lock(false);
        showResult({ sent: [...res.sent, ...again.sent], failed: again.failed, skipped: [...res.skipped, ...again.skipped] }, d, aud);
      });
    }

    $('confirm-btn').addEventListener('click', async () => {
      const d = draft(), aud = audience();
      hideConfirm();
      lock(true);
      try {
        const r = await post({ action: 'recipients', audience: aud, ...d });
        const emails = r.emails;
        logId = r.logId;
        const res = await sendTo(emails, d, aud);
        showResult(res, d, aud);
        if (!res.failed.length) { try { localStorage.removeItem(STORE); } catch {} }
      } catch (e) {
        show($('send-result'), 'error', esc(e.message) + ' Nothing was sent.');
      } finally {
        lock(false);
      }
    });
  })();`;

  const nonce = makeNonce();
  return adminPage({ title: 'Email', path: '/admin/broadcast', content, script, nonce });
}

export async function onRequestPost({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!isSameOriginJson(request)) return Response.json({ error: 'Forbidden' }, { status: 403 });

  let payload;
  try { payload = await request.json(); } catch {
    return Response.json({ error: 'Invalid request' }, { status: 400 });
  }
  const draft = pickDraft(payload);
  const isEmpty = !draft.subject && !draft.heading && !draft.body;

  switch (payload.action) {
    case 'preview': {
      const shown = isEmpty ? SAMPLE_DRAFT : {
        ...draft,
        heading: draft.heading || 'Your heading',
        body: draft.body || 'Your message',
        subject: draft.subject || 'Your subject',
      };
      return Response.json({ html: buildEmailHtml(shown, 'https://sproutaac.org/api/unsubscribe') });
    }

    case 'check': {
      const error = checkDraft(draft);
      return error ? Response.json({ error }, { status: 400 }) : Response.json({ ok: true });
    }

    case 'test': {
      const to = String(payload.to || '').trim().toLowerCase();
      if (!isValidEmail(to)) return Response.json({ error: 'Enter a valid email address to send the test to.' }, { status: 400 });
      const d = isEmpty ? SAMPLE_DRAFT : draft;
      const error = checkDraft(d);
      if (error) return Response.json({ error }, { status: 400 });
      const failure = await sendOne(env, { to, subject: `[TEST] ${d.subject}`, draft: d, listHeaders: false });
      if (failure) return Response.json({ error: `The test didn\u2019t send: ${failure}` }, { status: 502 });
      return Response.json({ ok: true, to, sample: isEmpty });
    }

    // Starts a send: the list to send to, and its history row
    case 'recipients': {
      const error = checkDraft(draft);
      if (error) return Response.json({ error }, { status: 400 });
      const emails = await audienceEmails(env, payload.audience);
      if (!emails) return Response.json({ error: 'Unknown audience' }, { status: 400 });
      const logId = await createLog(env, { subject: draft.subject, audience: payload.audience, total: emails.length, draft });
      return Response.json({ emails, logId });
    }

    // A sent email from the history, exactly as it went out
    case 'view': {
      const log = typeof payload.logId === 'string' ? await getLog(env, payload.logId) : null;
      if (!log) return Response.json({ error: 'That email isn\u2019t in the history.' }, { status: 404 });
      if (!log.draft) return Response.json({ missing: true });
      return Response.json({ draft: log.draft, html: buildEmailHtml(pickDraft(log.draft), 'https://sproutaac.org/api/unsubscribe') });
    }

    case 'finish': {
      const n = Number(payload.failed);
      if (typeof payload.logId === 'string' && Number.isInteger(n) && n >= 0) await setFailed(env, payload.logId, n);
      return Response.json({ ok: true });
    }

    case 'send': {
      const error = checkDraft(draft);
      if (error) return Response.json({ error }, { status: 400 });
      const allowed = await audienceEmails(env, payload.audience);
      if (!allowed) return Response.json({ error: 'Unknown audience' }, { status: 400 });
      const requested = Array.isArray(payload.emails) ? payload.emails : [];
      if (requested.length > SEND_BATCH) return Response.json({ error: 'Too many at once' }, { status: 400 });

      // Only people still subscribed (and in this audience) are sent to
      const allowedSet = new Set(allowed);
      const contentKey = (await sha256Hex(JSON.stringify(draft))).slice(0, 32);
      const sent = [], failed = [], skipped = [];
      for (const raw of requested) {
        const email = String(raw).toLowerCase();
        if (!allowedSet.has(email)) { skipped.push(email); continue; }
        if (sent.length || failed.length) await sleep(SEND_GAP_MS);
        const idempotencyKey = `broadcast/${contentKey}/${(await sha256Hex(email)).slice(0, 32)}`;
        const failure = await sendOne(env, { to: email, subject: draft.subject, draft, idempotencyKey, listHeaders: true });
        if (failure) failed.push({ email, error: failure }); else sent.push(email);
      }
      if (typeof payload.logId === 'string') await addSent(env, payload.logId, sent.length);
      return Response.json({ sent, failed, skipped });
    }

    default:
      return Response.json({ error: 'Unknown action' }, { status: 400 });
  }
}
