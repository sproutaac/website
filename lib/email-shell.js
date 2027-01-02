// One look for every email the site sends, matching sproutaac.org: cream
// background, the Sprout mark and name above a white rounded card, Lora
// headings, DM Sans text and the site's green button. Built from tables
// and inline styles so Gmail, Apple Mail and Outlook all show it the same.
// Callers pass trusted HTML for `body`: escape anything a person typed.

import { escapeHtml } from './security.js';

export const C = {
  forest: '#0F5C2E', green: '#1A8C45', fresh: '#A8F0C0', cream: '#FAF7F2', warm: '#F3EDE3',
  charcoal: '#1C1C1A', text: '#3D3D3A', muted: '#6B6860', line: '#E2D9CC',
};
export const SANS = "'DM Sans',Helvetica,Arial,sans-serif";
export const SERIF = "'Lora',Georgia,serif";

export const p = html =>
  `<p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:${C.text};font-family:${SANS}">${html}</p>`;

// A bulleted list as a table (Outlook ignores list padding): a small green
// dot, then the text, so wrapped lines stay lined up under the first word.
// `items` are trusted HTML.
export function bulletList(items) {
  const rows = items.map(html => `
                <tr>
                  <td width="22" style="vertical-align:top;padding:0 0 10px;font-size:16px;line-height:1.7;color:${C.green};font-family:${SANS}">&#9679;</td>
                  <td style="vertical-align:top;padding:0 0 10px;font-size:16px;line-height:1.7;color:${C.text};font-family:${SANS}">${html}</td>
                </tr>`).join('');
  return `
              <table cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 10px;width:100%">${rows}
              </table>`;
}

export function button(label, href) {
  return `
              <table cellpadding="0" cellspacing="0" role="presentation" style="margin:30px 0 6px">
                <tr><td style="background:${C.forest};border-radius:12px">
                  <a href="${escapeHtml(href)}" style="display:inline-block;padding:14px 28px;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;font-family:${SANS}">${escapeHtml(label)}</a>
                </td></tr>
              </table>`;
}

export const divider = `
              <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:28px 0">
                <tr><td style="height:1px;line-height:1px;font-size:1px;background:${C.line}">&nbsp;</td></tr>
              </table>`;

// eyebrow: small green label over the heading (optional)
// heading: plain text; headingEm: an optional word or phrase after it, in
// italic green like the site's headlines
// footer: trusted HTML under the card (the unsubscribe line)
export function emailShell({ title, preheader = '', eyebrow = '', heading, headingEm = '', body, footer = '' }) {
  const em = headingEm ? ` <em style="font-style:italic;color:${C.forest}">${escapeHtml(headingEm)}</em>` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light only">
  <title>${escapeHtml(title)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,700;1,700&family=DM+Sans:wght@400;600&display=swap" rel="stylesheet">
  <style>
    @media (max-width: 480px) {
      .card { padding: 30px 24px 26px !important; }
      .card h1 { font-size: 26px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:${C.cream};font-family:${SANS}">
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeHtml(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>` : ''}
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:${C.cream}">
    <tr><td align="center" style="padding:40px 16px 48px">
      <table width="560" cellpadding="0" cellspacing="0" role="presentation" style="max-width:560px;width:100%">
        <tr><td style="padding:0 4px 20px">
          <a href="https://sproutaac.org" style="text-decoration:none">
            <table cellpadding="0" cellspacing="0" role="presentation"><tr>
              <td style="vertical-align:middle;padding-right:10px"><img src="https://sproutaac.org/sprout-mark.png" width="28" height="36" alt="" style="display:block;border:0"></td>
              <td style="vertical-align:middle">
                <div style="font-family:${SERIF};font-size:20px;font-weight:700;color:${C.forest};line-height:1.1;letter-spacing:-0.3px">Sprout</div>
                <div style="font-family:${SANS};font-size:9px;font-weight:600;letter-spacing:1.5px;color:${C.green};line-height:1.4">AAC</div>
              </td>
            </tr></table>
          </a>
        </td></tr>
        <tr><td class="card" style="background:#ffffff;border:1.5px solid ${C.line};border-radius:20px;padding:40px 40px 34px">
          ${eyebrow ? `<p style="margin:0 0 12px;font-size:11px;font-weight:600;letter-spacing:2.5px;text-transform:uppercase;color:${C.green};font-family:${SANS}">${escapeHtml(eyebrow)}</p>` : ''}
          <h1 style="margin:0 0 24px;font-family:${SERIF};font-size:30px;font-weight:700;color:${C.charcoal};line-height:1.2;letter-spacing:-0.4px">${escapeHtml(heading)}${em}</h1>
          ${body}
        </td></tr>
        ${footer ? `<tr><td style="padding:24px 24px 0">
          <p style="margin:0;font-size:12px;color:${C.muted};text-align:center;line-height:1.7;font-family:${SANS}">${footer}</p>
        </td></tr>` : ''}
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function waitlistFooter(unsubLink) {
  const a = `color:${C.forest};text-decoration:underline`;
  return `You're getting this because you joined the Sprout AAC waitlist at <a href="https://sproutaac.org" style="${a}">sproutaac.org</a>.<br>
            <a href="${escapeHtml(unsubLink)}" style="${a}">Unsubscribe</a> &middot; <a href="mailto:hello@sproutaac.org" style="${a}">hello@sproutaac.org</a>`;
}
