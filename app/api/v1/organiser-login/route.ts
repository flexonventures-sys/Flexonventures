// POST /api/v1/organiser-login { email, password } -> 204 with the organiser session cookie, or 401.
// Organisers log in with a password for now (integration_settings "organiser_logins": { "<email>": "scrypt$salt$hash" }).
// A right password runs the engine's own organiser login (auth.requestCode, then auth.verifyCode with the code it
// made), so the session, allow-list and limits are exactly those of the email code; nothing is sent.
import { scryptSync, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { clientIp, rateLimit } from "@/lib/http";
import { call, codeRequest } from "@/lib/fx/store";

export const dynamic = "force-dynamic";

function matches(password: string, stored: string | undefined): boolean {
  const [scheme, salt, hash] = (stored ?? "").split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const want = Buffer.from(hash, "hex");
  const got = scryptSync(password, salt, want.length);
  return want.length > 0 && timingSafeEqual(want, got);
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  const body = (await req.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  try {
    rateLimit(`org-login:ip:${ip}`, 20, 15 * 60_000);
    rateLimit(`org-login:to:${email}`, 10, 15 * 60_000);
  } catch {
    return NextResponse.json({ error: "Too many tries: wait a few minutes" }, { status: 429 });
  }
  const { data } = await db().from("integration_settings").select("value").eq("key", "organiser_logins").maybeSingle();
  const logins = (data?.value ?? {}) as Record<string, string>;
  if (!email || !password || !matches(password, logins[email])) return NextResponse.json({ error: "That email and password do not match" }, { status: 401 });

  const cookie = req.headers.get("cookie") ?? "";
  const sessionKey = cookie.split(/;\s*/).find((c) => c.startsWith("fx_session="))?.slice("fx_session=".length) || null;
  const asked = await call({ method: "auth.requestCode", input: { channel: "email", role: "organiser", email }, sessionKey, origin: ip });
  if (!asked.result.ok) return NextResponse.json({ error: asked.result.error.message }, { status: asked.result.error.code === "rate_limited" || asked.result.error.code === "too_many_attempts" ? 429 : 401 });
  const id = (asked.result.data as { id: string }).id;
  const request = await codeRequest(id);
  if (!request?.code) return NextResponse.json({ error: "This email is not on the organiser list" }, { status: 401 });
  const done = await call({ method: "auth.verifyCode", input: { requestId: id, code: request.code }, sessionKey, origin: ip });
  if (!done.result.ok || !done.sessionKey) return NextResponse.json({ error: done.result.ok ? "Could not start the session" : done.result.error.message }, { status: 401 });
  const res = new NextResponse(null, { status: 204 });
  res.cookies.set("fx_session", done.sessionKey, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
