// POST /api/v1/rpc { method: "tournaments.get", input } -> Result<T> ({ ok: true, data } | { ok: false, error })
// Every method of the FLEXON web app (flexon-frontend apiSpec): its handler runs over the production store with
// the role checks of the contract. The session is the httpOnly fx_session cookie.
import { NextResponse } from "next/server";
import { call, codeRequest, stripOrigin } from "@/lib/fx/store";
import { deliver, emailCodeIsRight } from "@/lib/fx/deliver";
import { ownerInviteEmail, sendEmail } from "@/lib/fx/email";
import { clientIp, rateLimit } from "@/lib/http";
import { askIvAi, type GuideInput } from "@/lib/ivai";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const COOKIE = "fx_session";
const METHOD = /^[a-z]+\.[a-zA-Z]+$/;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { method?: unknown; input?: unknown } | null;
  const method = typeof body?.method === "string" && METHOD.test(body.method) ? body.method : null;
  if (!method) return NextResponse.json({ ok: false, error: { code: "validation", message: "Unknown method" } }, { status: 400 });
  const ip = clientIp(req);
  try { rateLimit(`fx:${ip}`, 600, 60_000); } catch { return NextResponse.json({ ok: false, error: { code: "rate_limited", message: "Too many requests: wait a moment" } }, { status: 429 }); }

  const cookie = req.headers.get("cookie") ?? "";
  const sessionKey = cookie.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || null;
  let input = body?.input ?? undefined;
  if (input === null) input = undefined;

  // Email logins: Supabase Auth sent the code; when it is right, the engine is given the code it expects.
  if (method === "auth.verifyCode" && input && typeof input === "object") {
    const typed = input as { requestId?: string; code?: string };
    const request = typed.requestId ? await codeRequest(typed.requestId) : null;
    if (request && request.channel === "email" && request.code !== "" && typed.code && (await emailCodeIsRight(request.destination, typed.code))) {
      input = { ...typed, code: request.code };
    }
  }

  if (method === "guide.ask") {
    try { rateLimit(`ivai:${ip}`, 30, 60_000); } catch { return NextResponse.json({ ok: false, error: { code: "rate_limited", message: "IV-AI needs a moment: try again in a minute" } }, { status: 429 }); }
  }

  try {
    const outcome = await call({ method, input, sessionKey, origin: ip });
    if (outcome.deliveries.length) await deliver(outcome.deliveries);
    // IV-AI: the engine checked the organiser and the input and made the offline reply; the model's reply replaces it.
    if (method === "guide.ask" && outcome.result.ok) {
      const reply = await askIvAi(input as GuideInput);
      if (reply) outcome.result = { ok: true, data: { ...(outcome.result.data as object), text: reply, source: "ai" } };
    }
    // A team owner with an email gets the invite by email (WhatsApp waits for Meta verification).
    if ((method === "teams.assignOwner" || method === "teams.create") && outcome.result.ok) {
      const owner = (input as { owner?: { name?: string; email?: string | null } } | undefined)?.owner;
      const team = (outcome.result.data as { name?: string }).name ?? "your team";
      if (owner?.email && !/\.(test|invalid|example|localhost)$/i.test(owner.email) && process.env.FX_NO_DELIVERY !== "1") {
        await sendEmail(owner.email, ownerInviteEmail(owner.name ?? "there", team)).catch((err) => console.error("owner invite email failed:", (err as Error).message));
      }
    }
    const res = new NextResponse(stripOrigin(JSON.stringify(outcome.result)), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
    if (outcome.sessionKey !== sessionKey) {
      if (outcome.sessionKey) res.cookies.set(COOKIE, outcome.sessionKey, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
      else res.cookies.delete(COOKIE);
    }
    return res;
  } catch (error) {
    console.error(`rpc ${method}`, error);
    return NextResponse.json({ ok: false, error: { code: "internal", message: "The server could not answer" } }, { status: 500 });
  }
}
