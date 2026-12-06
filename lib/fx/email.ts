// FLEXON transactional email (login codes) through Resend, with the official logo. Settings live in the database
// (integration_settings key "resend": { apiKey, from }), read on the server only; env RESEND_API_KEY / RESEND_FROM
// override them.
import { db } from "@/lib/supabase";

const SITE = "https://www.flexonventures.in";
const LOGO = `${SITE}/brand/flexon-logo.jpg`;

type ResendConfig = { apiKey: string; from: string };
let cached: { at: number; value: ResendConfig | null } | null = null;

export async function resendConfig(): Promise<ResendConfig | null> {
  if (cached && Date.now() - cached.at < 60_000) return cached.value;
  let value: ResendConfig | null = null;
  if (process.env.RESEND_API_KEY) value = { apiKey: process.env.RESEND_API_KEY, from: process.env.RESEND_FROM || "FLEXON <no-reply@flexonventures.in>" };
  else {
    const { data } = await db().from("integration_settings").select("value").eq("key", "resend").maybeSingle();
    const v = (data?.value ?? null) as Partial<ResendConfig> | null;
    if (v?.apiKey) value = { apiKey: v.apiKey, from: v.from || "FLEXON <no-reply@flexonventures.in>" };
  }
  cached = { at: Date.now(), value };
  return value;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** The FLEXON email frame: the logo on navy, the ball-yellow edge, the body, and the footer with the site. */
function frame(subject: string, body: string) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#F3F4F0;font-family:'Instrument Sans',Arial,Helvetica,sans-serif;color:#111111">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F4F0;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF">
<tr><td align="center" style="background:#0B1020;padding:20px"><img src="${LOGO}" width="132" height="132" alt="FLEXON Ventures" style="display:block;border:0;width:132px;height:132px"></td></tr>
<tr><td style="height:4px;background:#DDF33B;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:28px 28px 8px">
${body}
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #D6D8D1;font-size:12px;line-height:18px;color:#5A5C57">FLEXON · The sports ecosystem<br><a href="${SITE}" style="color:#1F4FD1;text-decoration:none">www.flexonventures.in</a></td></tr>
</table></td></tr></table></body></html>`;
}

/** The login code email: the FLEXON logo, the code large, how long it lasts, and a line for anyone who did not ask. */
export function codeEmail(code: string, minutes = 5) {
  const subject = `${code} is your FLEXON code`;
  const text = `Your FLEXON code is ${code}.

It works for ${minutes} minutes. If you did not ask for it, ignore this email.

FLEXON · The sports ecosystem
${SITE}`;
  const body = `<p style="margin:0 0 6px;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#1F4FD1">Your code</p>
<p style="margin:0 0 18px;font-size:16px;line-height:24px">Enter this code in FLEXON to log in.</p>
<p style="margin:0 0 18px;font-family:'Courier New',monospace;font-size:38px;font-weight:700;letter-spacing:10px;color:#111111">${esc(code)}</p>
<p style="margin:0 0 6px;font-size:14px;line-height:22px;color:#5A5C57">It works for ${minutes} minutes. Never share it: FLEXON will never ask you for it.</p>
<p style="margin:0 0 24px;font-size:14px;line-height:22px;color:#5A5C57">Did not ask for a code? Ignore this email.</p>`;
  return { subject, text, html: frame(subject, body) };
}

/** The team owner's invite: which team, where to log in, and that the login is a code to this email. */
export function ownerInviteEmail(name: string, team: string) {
  const subject = `You manage ${team} on FLEXON`;
  const url = `${SITE}/owner`;
  const text = `Hello ${name},\n\nFLEXON made you the team owner of ${team}. Open ${url}, choose "Use email instead" and enter this email: we send you a 6-digit code to log in.\n\nYou can pick lineups, manage the squad and follow the fixtures of your team.\n\nFLEXON · The sports ecosystem\n${SITE}`;
  const body = `<p style="margin:0 0 6px;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#1F4FD1">Team owner</p>
<p style="margin:0 0 14px;font-size:16px;line-height:24px">Hello ${esc(name)}, FLEXON made you the team owner of <strong>${esc(team)}</strong>.</p>
<p style="margin:0 0 18px;font-size:15px;line-height:23px">Open the team owner view, choose <strong>Use email instead</strong> and enter this email. We send a 6-digit code to log in.</p>
<p style="margin:0 0 22px"><a href="${url}" style="display:inline-block;background:#111111;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px">Open the team owner view</a></p>
<p style="margin:0 0 24px;font-size:14px;line-height:22px;color:#5A5C57">Pick lineups, manage your squad and follow your fixtures.</p>`;
  return { subject, text, html: frame(subject, body) };
}

/** Sends one email; throws with Resend's message when it is refused. */
export async function sendEmail(to: string, mail: { subject: string; text: string; html: string }): Promise<string> {
  const cfg = await resendConfig();
  if (!cfg) throw new Error("Email sending is not configured");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${cfg.apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ from: cfg.from, to: [to], subject: mail.subject, text: mail.text, html: mail.html }),
  });
  const j = (await r.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!r.ok || !j.id) throw new Error(j.message || `Resend refused the email (${r.status})`);
  return j.id;
}
