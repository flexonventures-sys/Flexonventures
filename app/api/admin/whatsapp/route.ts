// Admin WhatsApp Cloud API integration & OTP diagnostics:
//   GET   current config status (masked secrets), recent OTP logs, and optional ?check=meta live Graph API status
//   PUT   save Meta WhatsApp Cloud API credentials (Permanent Access Token, Phone Number ID, WABA ID, template, etc.)
//   POST  { action: "create-template" | "send-test", phone? }
import { z } from "zod";
import { body, HttpError, normPhone, ok, route } from "@/lib/http";
import { db } from "@/lib/supabase";
import { audit, requireStaff } from "@/lib/session";
import { createOtpTemplate, getMetaStatus, whatsappStatus } from "@/lib/whatsapp";
import { getWhatsAppConfig, issueWhatsAppOtp, saveWhatsAppConfig } from "@/lib/otp";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  await requireStaff();
  const cfg = await getWhatsAppConfig(true);
  const checkMeta = new URL(req.url).searchParams.get("check") === "meta";
  const [meta, otps] = await Promise.all([
    checkMeta && cfg.token ? getMetaStatus(cfg).catch((e) => ({ error: e.message })) : null,
    db()
      .from("whatsapp_otps")
      .select("id, phone, purpose, delivery_status, delivery_error, meta_message_id, attempts, verified_at, expires_at, created_at")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  return ok({
    status: whatsappStatus(cfg),
    meta,
    otps: (otps.data ?? []).map((o) => ({ ...o, phone: o.phone.slice(0, -4) + "****" })),
  });
});

const Save = z.object({
  token: z.string().optional(),
  phoneNumberId: z.string().optional(),
  wabaId: z.string().optional(),
  template: z.string().optional(),
  lang: z.string().optional(),
  mode: z.enum(["template", "text"]).optional(),
  appSecret: z.string().optional(),
  verifyToken: z.string().optional(),
});

export const PUT = route(async (req: Request) => {
  const staff = await requireStaff();
  if (staff.role !== "admin") throw new HttpError(403, "Only admins can update integration credentials");
  const patch = await body(req, Save);
  const cfg = await saveWhatsAppConfig(patch, staff.profileId);
  await audit(staff.profileId, "whatsapp.config", "integration_settings", "whatsapp", {
    hasToken: Boolean(cfg.token),
    phoneNumberId: cfg.phoneNumberId,
    wabaId: cfg.wabaId,
    template: cfg.template,
    mode: cfg.mode,
  });
  return ok({ status: whatsappStatus(cfg) });
});

const Act = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create-template") }),
  z.object({ action: z.literal("send-test"), phone: z.string() }),
]);

export const POST = route(async (req: Request) => {
  const staff = await requireStaff();
  const i = await body(req, Act);
  const cfg = await getWhatsAppConfig(true);
  if (i.action === "create-template") {
    const res = await createOtpTemplate(cfg);
    await audit(staff.profileId, "whatsapp.template.create", "whatsapp", cfg.template, res);
    return ok(res);
  }
  const phone = normPhone(i.phone);
  try {
    return ok(await issueWhatsAppOtp(phone, "verify_phone", staff.profileId));
  } catch (e) {
    // Staff testing the integration need Meta's actual reason, not the player-facing message
    const { data: last } = await db().from("whatsapp_otps").select("delivery_error").eq("phone", phone).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (last?.delivery_error) throw new HttpError(502, "Meta refused the message: " + last.delivery_error);
    throw e;
  }
});
