// WhatsApp Cloud API (Meta) pure client & HMAC helpers (no DB dependency so unit tests run directly).
import { createHmac, timingSafeEqual } from "node:crypto";

const graph = () => process.env.WHATSAPP_API_BASE || "https://graph.facebook.com/v21.0";

export type WhatsAppConfig = {
  token: string;
  phoneNumberId: string;
  wabaId: string;
  template: string;
  lang: string;
  mode: "template" | "text";
  appSecret: string;
  verifyToken: string;
  source: "env" | "console" | "mixed" | "none";
};

export function envWhatsAppConfig(): WhatsAppConfig {
  const env = process.env;
  const pick = (v?: string) => (v && v.trim()) || "";
  const token = pick(env.WHATSAPP_TOKEN);
  const phoneNumberId = pick(env.WHATSAPP_PHONE_NUMBER_ID);
  const wabaId = pick(env.WHATSAPP_BUSINESS_ACCOUNT_ID);
  const template = pick(env.WHATSAPP_OTP_TEMPLATE) || "flexon_login_code";
  const lang = pick(env.WHATSAPP_OTP_LANG) || "en";
  const mode = (pick(env.WHATSAPP_OTP_MODE) === "text" ? "text" : "template") as "template" | "text";
  const appSecret = pick(env.WHATSAPP_APP_SECRET);
  const verifyToken = pick(env.WHATSAPP_VERIFY_TOKEN);
  return {
    token, phoneNumberId, wabaId, template, lang, mode, appSecret, verifyToken,
    source: token || phoneNumberId || wabaId ? "env" : "none",
  };
}

export function whatsappStatus(cfg: WhatsAppConfig) {
  const mask = (s: string) => (s.length > 10 ? `${s.slice(0, 6)}…${s.slice(-4)}` : s ? "configured" : "");
  return {
    configured: Boolean(cfg.token && cfg.phoneNumberId),
    hasToken: Boolean(cfg.token),
    tokenPreview: mask(cfg.token),
    phoneNumberId: cfg.phoneNumberId,
    wabaId: cfg.wabaId,
    template: cfg.template,
    lang: cfg.lang,
    mode: cfg.mode,
    hasAppSecret: Boolean(cfg.appSecret),
    hasVerifyToken: Boolean(cfg.verifyToken),
    verifyToken: cfg.verifyToken,
    source: cfg.source,
    supabaseSmsHookConfigured: Boolean(process.env.SEND_SMS_HOOK_SECRET),
  };
}

export function whatsappConfigured() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

async function metaFetch(path: string, token: string, init?: RequestInit) {
  const r = await fetch(`${graph()}/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const detail = j?.error?.error_user_msg || j?.error?.message || `Meta WhatsApp API error (${r.status})`;
    throw Object.assign(new Error(detail), { code: j?.error?.code, status: r.status });
  }
  return j;
}

export async function sendWhatsAppOtp(phoneE164: string, otp: string, cfg?: WhatsAppConfig) {
  const c = cfg ?? envWhatsAppConfig();
  if (!c.token || !c.phoneNumberId) throw new Error("WhatsApp Cloud API credentials are not configured");
  const to = phoneE164.replace(/\D/g, "");
  const payload =
    c.mode === "text"
      ? {
          messaging_product: "whatsapp",
          to,
          type: "text",
          text: { preview_url: false, body: `Your Flexon Sports Hub verification code is *${otp}*. It expires in 10 minutes. Do not share this code.` },
        }
      : {
          messaging_product: "whatsapp",
          to,
          type: "template",
          template: {
            name: c.template || "flexon_login_code",
            language: { code: c.lang || "en" },
            components: [
              { type: "body", parameters: [{ type: "text", text: otp }] },
              { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: otp }] },
            ],
          },
        };
  const j = await metaFetch(`${c.phoneNumberId}/messages`, c.token, { method: "POST", body: JSON.stringify(payload) });
  return j?.messages?.[0]?.id as string | undefined;
}

export async function createOtpTemplate(cfg: WhatsAppConfig) {
  if (!cfg.token || !cfg.wabaId) throw new Error("Set WHATSAPP_TOKEN and WhatsApp Business Account ID (WABA ID) first");
  return metaFetch(`${cfg.wabaId}/message_templates`, cfg.token, {
    method: "POST",
    body: JSON.stringify({
      name: cfg.template || "flexon_login_code",
      language: cfg.lang || "en",
      category: "AUTHENTICATION",
      components: [
        { type: "BODY", add_security_recommendation: true },
        { type: "FOOTER", code_expiration_minutes: 10 },
        { type: "BUTTONS", buttons: [{ type: "OTP", otp_type: "COPY_CODE", text: "Copy code" }] },
      ],
    }),
  });
}

export async function getMetaStatus(cfg: WhatsAppConfig) {
  if (!cfg.token) throw new Error("WhatsApp Permanent Access Token is not set");
  const [phone, templates] = await Promise.all([
    cfg.phoneNumberId ? metaFetch(`${cfg.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,code_verification_status,status`, cfg.token).catch((e) => ({ error: e.message })) : null,
    cfg.wabaId ? metaFetch(`${cfg.wabaId}/message_templates?name=${encodeURIComponent(cfg.template || "flexon_login_code")}&fields=name,language,status,category,rejected_reason`, cfg.token).catch((e) => ({ error: e.message })) : null,
  ]);
  return { phone, templates: templates?.data ?? templates };
}

const otpSecret = () => process.env.SUPABASE_JWT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "flexon-dev-otp-secret";

export function hashOtp(phone: string, otp: string) {
  return createHmac("sha256", otpSecret()).update(`${phone}:${otp}`).digest("hex");
}

export function verifyOtpHash(phone: string, otp: string, expectedHex: string) {
  const got = Buffer.from(hashOtp(phone, otp), "hex");
  const exp = Buffer.from(expectedHex, "hex");
  return got.length === exp.length && timingSafeEqual(got, exp);
}

export function verifyAuthHook(raw: string, headers: Headers, secret = process.env.SEND_SMS_HOOK_SECRET ?? "") {
  const id = headers.get("webhook-id"), ts = headers.get("webhook-timestamp"), sigs = headers.get("webhook-signature");
  if (!secret || !id || !ts || !sigs) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const key = Buffer.from(secret.replace(/^v1,/, "").replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${ts}.${raw}`).digest();
  return sigs.split(" ").some((s) => {
    const [, b64] = s.split(",");
    if (!b64) return false;
    const got = Buffer.from(b64, "base64");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}
