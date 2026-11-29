import { z } from "zod";
import { body, clientIp, HttpError, normPhone, ok, rateLimit, route } from "@/lib/http";
import { audit, requireStaff } from "@/lib/session";
import { db } from "@/lib/supabase";

const CreateIn = z.object({
  business_key: z.enum(["play", "builds", "events", "venues"]),
  name: z.string().trim().min(2, "Enter your name").max(80),
  phone: z.string().trim().min(7, "Enter a valid phone number").max(24),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  message: z.string().trim().min(5, "Please add a short message").max(1500),
});

const MarkIn = z.object({
  id: z.string().uuid(),
  read: z.boolean().default(true),
});

export const POST = route(async (req: Request) => {
  rateLimit(`enq:${clientIp(req)}`, 10, 15 * 60_000);
  const input = await body(req, CreateIn);
  const client = db();

  const { data: biz, error: bizErr } = await client
    .from("site_businesses")
    .select("key, title, status")
    .eq("key", input.business_key)
    .maybeSingle();
  if (bizErr) throw bizErr;
  if (!biz) throw new HttpError(404, "Business line not found");
  if (biz.status === "coming_soon") {
    throw new HttpError(403, `${biz.title} is coming soon and is not accepting enquiries yet.`);
  }

  const phone = normPhone(input.phone) || input.phone;
  const { data, error } = await client
    .from("enquiries")
    .insert({
      business_key: input.business_key,
      name: input.name,
      phone,
      email: input.email || null,
      message: input.message,
    })
    .select("id, business_key, created_at")
    .single();
  if (error) throw error;

  return ok({ ok: true, enquiry: data }, { status: 201 });
});

export const GET = route(async (req: Request) => {
  await requireStaff();
  const url = new URL(req.url);
  const unreadOnly = url.searchParams.get("unread") === "1";

  let query = db()
    .from("enquiries")
    .select("id, business_key, name, phone, email, message, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (unreadOnly) {
    query = query.is("read_at", null);
  }
  const { data, error } = await query;
  if (error) throw error;
  return ok({ enquiries: data ?? [] });
});

export const PATCH = route(async (req: Request) => {
  const staff = await requireStaff();
  const input = await body(req, MarkIn);
  const read_at = input.read ? new Date().toISOString() : null;
  const { data, error } = await db()
    .from("enquiries")
    .update({ read_at })
    .eq("id", input.id)
    .select("id, read_at")
    .single();
  if (error) throw error;
  await audit(staff.profileId, input.read ? "enquiry_read" : "enquiry_unread", "enquiries", input.id);
  return ok({ enquiry: data });
});
