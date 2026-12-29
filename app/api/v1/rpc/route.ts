// POST /api/v1/rpc { method: "tournaments.get", input } -> Result<T> ({ ok: true, data } | { ok: false, error })
// Every method of the FLEXON web app (flexon-frontend apiSpec): its handler runs over the production store with
// the role checks of the contract. Each view has its own login: the session is the httpOnly cookie of the view
// the browser names in `x-fx-realm` (lib/fx/realm.ts).
import { NextResponse } from "next/server";
import { call, codeRequest, sessionFor, stripOrigin } from "@/lib/fx/store";
import { deliver, emailCodeIsRight } from "@/lib/fx/deliver";
import { ownerInviteEmail, sendEmail } from "@/lib/fx/email";
import { clientIp, rateLimit } from "@/lib/http";
import { askIvAi, type GuideInput } from "@/lib/ivai";
import { COOKIE_OPTIONS, allows, keyFor, realmOf } from "@/lib/fx/realm";

export const dynamic = "force-dynamic";
// IV-AI may take a minute or two to read a long handbook; every other call answers in well under a second.
export const maxDuration = 120;

const METHOD = /^[a-z]+\.[a-zA-Z]+$/;

const realmRefusal: Record<string, string> = {
  play: "This login is for players. Organisers and team owners log in on their own view.",
  organiser: "This login is for organisers only.",
  owner: "This login is for team owners only.",
  ref: "This login is for the referee of a court.",
};

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { method?: unknown; input?: unknown } | null;
  const method = typeof body?.method === "string" && METHOD.test(body.method) ? body.method : null;
  if (!method) return NextResponse.json({ ok: false, error: { code: "validation", message: "Unknown method" } }, { status: 400 });
  const ip = clientIp(req);
  try { rateLimit(`fx:${ip}`, 600, 60_000); } catch { return NextResponse.json({ ok: false, error: { code: "rate_limited", message: "Too many requests: wait a moment" } }, { status: 429 }); }

  const realm = realmOf(req);
  const { key: sessionKey, adopt, borrowed } = await keyFor(req, realm, method);
  // The organiser's session lent to the court view is never ended from there.
  if (borrowed && method === "auth.logout") return NextResponse.json({ ok: true, data: { done: true } }, { headers: { "cache-control": "no-store" } });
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
      if (reply) outcome.result = { ok: true, data: { ...(outcome.result.data as { sport?: string | null }), text: reply.text, plan: reply.plan, ...(reply.sport ? { sport: reply.sport } : {}), source: "ai" } };
    }
    // A team owner with an email gets the invite by email (WhatsApp waits for Meta verification).
    if ((method === "teams.assignOwner" || method === "teams.create") && outcome.result.ok) {
      const owner = (input as { owner?: { name?: string; email?: string | null } } | undefined)?.owner;
      const team = (outcome.result.data as { name?: string }).name ?? "your team";
      if (owner?.email && !/\.(test|invalid|example|localhost)$/i.test(owner.email) && process.env.FX_NO_DELIVERY !== "1") {
        await sendEmail(owner.email, ownerInviteEmail(owner.name ?? "there", team)).catch((err) => console.error("owner invite email failed:", (err as Error).message));
      }
    }
    // A login of another view's role never starts a session in this view (a player is never the organiser here).
    let changed = outcome.sessionKey !== sessionKey;
    if (changed && outcome.sessionKey) {
      const started = await sessionFor(outcome.sessionKey);
      if (!allows(realm, started?.role)) {
        changed = false;
        outcome.result = { ok: false, error: { code: "forbidden", message: realmRefusal[realm.name] } };
      }
    }
    if (method === "auth.getSession" && outcome.result.ok) {
      const session = outcome.result.data as { role?: string } | null;
      if (session && !allows(realm, session.role)) outcome.result = { ok: true, data: null };
    }
    const res = new NextResponse(stripOrigin(JSON.stringify(outcome.result)), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
    if (changed && !borrowed) {
      if (outcome.sessionKey) res.cookies.set(realm.cookie, outcome.sessionKey, COOKIE_OPTIONS);
      else res.cookies.delete(realm.cookie);
    } else if (adopt && sessionKey && outcome.sessionKey === sessionKey) {
      res.cookies.set(realm.cookie, sessionKey, COOKIE_OPTIONS);
    }
    return res;
  } catch (error) {
    console.error(`rpc ${method}`, error);
    return NextResponse.json({ ok: false, error: { code: "internal", message: "The server could not answer" } }, { status: 500 });
  }
}
