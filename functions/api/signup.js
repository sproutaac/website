import { escapeHtml, isValidEmail, makeUnsubToken, rateLimit } from '../../lib/security.js';
import { C, SANS, button, emailShell, p, waitlistFooter } from '../../lib/email-shell.js';

function buildConfirmationEmail(unsubLink) {
  return emailShell({
    title: "You're on the Sprout AAC waitlist",
    preheader: "Thanks for joining. We'll email you when Sprout comes to iPad, iPhone and Android.",
    eyebrow: "You're on the list",
    heading: "Thanks for joining",
    headingEm: 'Sprout.',
    body:
      p('Sprout AAC is a free, open-source communication app for children who communicate differently, including kids with autism, cerebral palsy and developmental delays. No subscription and no paywall, ever.') +
      p("We'll email you when Sprout is ready on iPad, iPhone and Android. If we write before then, it's because we'd love your input on what we build next.") +
      p(`On a Mac? You can <a href="https://github.com/sproutaac/app/releases/latest" style="color:${C.forest};font-weight:600">download Sprout for Mac</a> today.`) +
      button('Visit sproutaac.org', 'https://sproutaac.org'),
    footer: waitlistFooter(unsubLink),
  });
}

function buildAdminNotificationEmail(email, betaTester, adminLink) {
  const time = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Phoenix' });
  return emailShell({
    title: 'New waitlist signup',
    eyebrow: 'New waitlist signup',
    heading: 'Someone just',
    headingEm: 'joined.',
    body: `
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 20px">
            <tr><td style="background:${C.warm};border-radius:12px;padding:16px 20px">
              <p style="margin:0 0 4px;font-size:11px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;color:${C.muted};font-family:${SANS}">Email</p>
              <p style="margin:0;font-size:17px;font-weight:600;color:${C.forest};font-family:${SANS}">${escapeHtml(email)}</p>
              <p style="margin:8px 0 0;font-size:14px;color:${C.muted};font-family:${SANS}">${betaTester ? 'Wants to beta test' : 'Not a beta tester'} &middot; ${time} Arizona time</p>
            </td></tr>
          </table>` + button('Open the admin page', adminLink),
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  let email, betaTester = 0;
  try {
    const body = await request.json();
    email = (body.email || '').toLowerCase().trim();
    betaTester = body.betaTester ? 1 : 0;
  } catch {
    return Response.json({ error: 'Invalid request' }, { status: 400 });
  }

  if (!isValidEmail(email)) {
    return Response.json({ error: 'Invalid email' }, { status: 400 });
  }

  // Stops scripts from using the form to email arbitrary addresses.
  try {
    const allowed = await rateLimit(env, request, { bucket: 'signup', limit: 5, windowSeconds: 3600 });
    if (!allowed) return Response.json({ error: 'Too many signups from this network. Try again in an hour.' }, { status: 429 });
  } catch (err) {
    // Fail closed: without the limiter, the form could be used to send
    // confirmation emails to any address
    console.error('Rate limit error:', err);
    return Response.json({ error: 'Something went wrong. Please try again in a minute.' }, { status: 503 });
  }

  // Store in D1 — INSERT OR IGNORE silently handles duplicates
  let isNew = true;
  try {
    const existing = await env.DB.prepare(
      `SELECT id FROM "WaitlistSignup" WHERE email = ?`
    ).bind(email).first();
    isNew = !existing;
    if (isNew) {
      await env.DB.prepare(
        `INSERT INTO "WaitlistSignup" (id, email, createdAt, betaTester) VALUES (?, ?, ?, ?)`
      ).bind(crypto.randomUUID(), email, new Date().toISOString(), betaTester).run();
    }
  } catch (err) {
    console.error('DB error:', err);
    return Response.json({ error: 'Server error' }, { status: 500 });
  }

  if (env.RESEND_API_KEY) {
    const token = await makeUnsubToken(email, env);
    const unsubLink = `https://sproutaac.org/api/unsubscribe?email=${encodeURIComponent(email)}&token=${token}`;
    const adminLink = 'https://sproutaac.org/admin';

    context.waitUntil((async () => {
      if (isNew) {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'Sprout AAC <hello@sproutaac.org>',
            to: email,
            subject: "You're on the Sprout AAC waitlist",
            html: buildConfirmationEmail(unsubLink),
            headers: { 'List-Unsubscribe': `<${unsubLink}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
            text: `Thanks for joining Sprout.\n\nSprout AAC is a free, open-source communication app for children who communicate differently. We'll email you when it's ready on iPad, iPhone and Android.\n\nOn a Mac? Download Sprout for Mac today: https://github.com/sproutaac/app/releases/latest\n\nLearn more: https://sproutaac.org\n\nUnsubscribe: ${unsubLink}`,
          }),
        }).catch(err => console.error('Resend confirmation error:', err));
      }

      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Sprout AAC <hello@sproutaac.org>',
          to: env.NOTIFICATION_EMAIL || 'hello@sproutaac.org',
          subject: `New waitlist signup: ${email}`,
          html: buildAdminNotificationEmail(email, betaTester, adminLink),
          text: `New Sprout AAC waitlist signup\n\nEmail: ${email}\nBeta tester: ${betaTester ? 'yes' : 'no'}\n\nAdmin: ${adminLink}`,
        }),
      }).catch(err => console.error('Resend admin error:', err));
    })());
  }

  return Response.json({ ok: true });
}
