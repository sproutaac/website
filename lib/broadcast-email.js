// The branded email the admin Email page sends to the waitlist. Everything
// typed on that page is escaped, so a "<" or "&" shows as written and
// can't break the email's HTML.

import { escapeHtml } from './security.js';

const FONT = "'DM Sans',Helvetica,Arial,sans-serif";

// Used when a test is sent before anything is written
export const SAMPLE_DRAFT = {
  subject: 'Test email from Sprout AAC',
  previewText: 'Checking that waitlist emails arrive.',
  heading: 'This is a test.',
  body: 'If you can read this, emails from the Sprout AAC admin page are working.\n\nThis is what waitlist emails look like.',
  ctaLabel: '',
  ctaUrl: '',
};

// Returns an error message, or null when the draft can be sent
export function checkDraft(d) {
  if (!d.subject?.trim() || !d.heading?.trim() || !d.body?.trim()) {
    return 'Fill in the subject, heading and message first.';
  }
  if (d.subject.length > 200) return 'Keep the subject under 200 characters.';
  if (Boolean(d.ctaLabel?.trim()) !== Boolean(d.ctaUrl?.trim())) {
    return 'A button needs both a label and a link, or neither.';
  }
  if (d.ctaUrl?.trim()) {
    let url;
    try { url = new URL(d.ctaUrl.trim()); } catch { return 'The button link isn\u2019t a valid web address.'; }
    if (url.protocol !== 'https:') return 'The button link must start with https://';
  }
  return null;
}

// Reads only the known fields, as trimmed strings
export function pickDraft(payload) {
  const s = v => (typeof v === 'string' ? v.trim() : '');
  return {
    subject: s(payload.subject).replace(/[\r\n]+/g, ' '),
    previewText: s(payload.previewText),
    heading: s(payload.heading),
    body: s(payload.body).replace(/\r\n/g, '\n'),
    ctaLabel: s(payload.ctaLabel),
    ctaUrl: s(payload.ctaUrl),
  };
}

export function buildEmailHtml(d, unsubLink) {
  const paragraphs = d.body.split(/\n\s*\n/).map(p =>
    `<p style="margin:0 0 20px;font-size:16px;line-height:1.75;color:#3D3D3A;font-family:${FONT};font-weight:300">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`
  ).join('');
  const cta = d.ctaLabel && d.ctaUrl ? `
          <table cellpadding="0" cellspacing="0" role="presentation" style="margin:32px 0">
            <tr><td style="background:#0F5C2E;border-radius:10px;padding:15px 32px">
              <a href="${escapeHtml(d.ctaUrl)}" style="color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;font-family:${FONT}">${escapeHtml(d.ctaLabel)}</a>
            </td></tr>
          </table>` : '';
  const preview = d.previewText
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeHtml(d.previewText)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>`
    : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(d.subject)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Lora:wght@700&family=DM+Sans:wght@300;400;600&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:#FAF7F2;font-family:${FONT}">
  ${preview}
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#FAF7F2;padding:48px 0">
    <tr><td align="center">
      <table width="580" cellpadding="0" cellspacing="0" role="presentation" style="max-width:580px;width:100%">
        <tr><td style="background:#0F5C2E;border-radius:16px 16px 0 0;padding:28px 40px">
          <span style="font-family:'Lora',Georgia,serif;font-size:22px;font-weight:700;color:#ffffff">Sprout</span>
          <span style="display:inline-block;font-size:9px;font-weight:700;letter-spacing:2.5px;color:#A8F0C0;vertical-align:middle;margin-left:8px">AAC</span>
        </td></tr>
        <tr><td style="background:#ffffff;padding:44px 40px 36px;border-left:1px solid #E8E3DB;border-right:1px solid #E8E3DB">
          <h1 style="margin:0 0 28px;font-family:'Lora',Georgia,serif;font-size:30px;font-weight:700;color:#1A1A1A;line-height:1.2">${escapeHtml(d.heading)}</h1>
          ${paragraphs}${cta}
        </td></tr>
        <tr><td style="background:#FAF7F2;border-radius:0 0 16px 16px;padding:24px 40px;border:1px solid #E8E3DB;border-top:none">
          <p style="margin:0;font-size:12px;color:#8A847A;text-align:center;line-height:1.7;font-family:${FONT}">
            You're receiving this because you joined the Sprout AAC waitlist at
            <a href="https://sproutaac.org" style="color:#1A8C45;text-decoration:none">sproutaac.org</a>.<br>
            <a href="${escapeHtml(unsubLink)}" style="color:#1A8C45;text-decoration:none">Unsubscribe</a> · <a href="mailto:hello@sproutaac.org" style="color:#1A8C45;text-decoration:none">hello@sproutaac.org</a>
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function buildEmailText(d, unsubLink) {
  return `${d.heading}\n\n${d.body}${d.ctaLabel && d.ctaUrl ? `\n\n${d.ctaLabel}: ${d.ctaUrl}` : ''}\n\n---\nYou're receiving this because you joined the Sprout AAC waitlist at sproutaac.org.\nUnsubscribe: ${unsubLink}`;
}
