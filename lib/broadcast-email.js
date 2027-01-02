// The branded email the admin Email page sends to the waitlist. Everything
// typed on that page is escaped, so a "<" or "&" shows as written and
// can't break the email's HTML.

import { escapeHtml } from './security.js';
import { button, emailShell, p, waitlistFooter } from './email-shell.js';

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
  const paragraphs = d.body.split(/\n\s*\n/).map(para => p(escapeHtml(para).replace(/\n/g, '<br>'))).join('');
  return emailShell({
    title: d.subject,
    preheader: d.previewText,
    heading: d.heading,
    body: paragraphs + (d.ctaLabel && d.ctaUrl ? button(d.ctaLabel, d.ctaUrl) : ''),
    footer: waitlistFooter(unsubLink),
  });
}

export function buildEmailText(d, unsubLink) {
  return `${d.heading}\n\n${d.body}${d.ctaLabel && d.ctaUrl ? `\n\n${d.ctaLabel}: ${d.ctaUrl}` : ''}\n\n---\nYou're getting this because you joined the Sprout AAC waitlist at sproutaac.org.\nUnsubscribe: ${unsubLink}`;
}
