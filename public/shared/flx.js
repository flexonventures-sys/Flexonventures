/* Flexon API bridge.
 * Bridges the public hub & organiser matchday app to Next.js APIs, WhatsApp Cloud API OTP,
 * Supabase Realtime live scores, and offline-first referee rally queuing.
 */
(function () {
  "use strict";
  const X = window.FLXApp, F = window.__FLX || {};
  if (!X) return;
  const { Acts, M, render, toast, parse } = X;
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const isAdmin = location.pathname.startsWith("/admin") || location.pathname.startsWith("/organiser");
  const live = !!F.live;

  async function api(path, body, method) {
    const r = await fetch("/api/" + path, {
      method: method || (body ? "POST" : "GET"),
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Something went wrong (" + r.status + ")");
    return j;
  }
  const otp = () => $$("[data-otp]").map((i) => i.value).join("");
  function wrap(name, before) {
    const orig = Acts[name];
    let running = false; // ignore double taps while this action's request is in flight
    Acts[name] = async (a, e) => {
      if (!live) return orig && orig(a, e);
      if (running) return;
      running = true;
      try { if ((await before(a, e)) === false) return; } catch (err) { toast(err.message); return; } finally { running = false; }
      orig && orig(a, e);
    };
  }
  window.FLX = { api };

  /* ------------------------------------------------------------- public view */
  if (!isAdmin) {
    const reg = { phone: "", email: "", name: "", dob: "", tshirt: "M", gender: "M", dupr: "" };
    const syncMe = async () => {
      try {
        const me = await api("auth/me");
        window.__FLX_ME = me;
        if (window.__FLX_STATE) window.__FLX_STATE.loggedIn = !!me.loggedIn;
        if (me.loggedIn) {
          if (!reg.name && me.name) reg.name = me.name;
          if (!reg.phone && me.phone) reg.phone = String(me.phone).replace(/^\+91/, "");
          if (!reg.email && me.email) reg.email = me.email;
        }
        render();
      } catch {}
    };
    if (live) { X.App.__lastRoute = parse().name; syncMe(); }

    const phoneIn = (id) => (window.FLXPhone ? window.FLXPhone(id) : ($("#" + id) || {}).value || "");
    wrap("send", async () => {
      const usePhone = !!$("#l-p");
      const phone = usePhone ? phoneIn("l-p") : "", email = usePhone ? "" : ($("#l-e") || {}).value || "";
      if (!phone && !email) throw new Error(usePhone ? "Enter your WhatsApp mobile number" : "Enter your email");
      const r = await api("auth/otp", { phone: phone || undefined, email: email || undefined, channel: "whatsapp", role: "player", purpose: "login" });
      if (r && r.needsRegister) {
        // No account uses this number: go straight to registration with it filled in
        location.hash = "#/register?phone=" + encodeURIComponent(phone.startsWith("+") ? phone : "+91" + phone);
        toast("No account for this number yet. Create one in a minute.");
        return false;
      }
      reg.phone = phone; reg.email = email;
      toast(phone ? "Code sent on WhatsApp" : "Code sent to your email");
    });
    wrap("pwlogin", async () => {
      const byPhone = !!$("#l-pp");
      const phone = byPhone ? phoneIn("l-pp") : "";
      if (byPhone && !phone) throw new Error("Enter your mobile number");
      try {
        await api("auth/password", { ...(byPhone ? { phone } : { email: ($("#l-e") || {}).value }), password: ($("#l-pw") || {}).value, role: "player" });
      } catch (e) {
        if (/No account uses this mobile/.test(e.message)) {
          location.hash = "#/register?phone=" + encodeURIComponent(phone.startsWith("+") ? phone : "+91" + phone);
          toast("No account for this number yet. Create one in a minute.");
          return false;
        }
        throw e;
      }
      await syncMe();
    });
    wrap("login", async () => {
      await api("auth/verify", { phone: reg.phone, email: reg.email, code: otp() });
      await syncMe();
    });
    wrap("resend-otp", async () => {
      const phone = reg.phone || (window.__FLX_STATE && window.__FLX_STATE.reg.p) || "";
      await api("auth/otp", { phone, channel: "whatsapp", role: "player", purpose: "register" });
      toast("New WhatsApp code sent");
    });
    wrap("next", async () => {
      const step = $(".step-l") ? +($(".step-l").textContent.match(/Step (\d)/) || [])[1] : 0;
      if (step === 1) { const c = $("input[name=cat]:checked"); reg.cat = c && c.value; }
      if (step === 2) {
        reg.phone = ($("#f-p") || {}).value || "";
        reg.name = ($("#f-n") || {}).value || "";
        reg.email = ($("#f-e") || {}).value || "";
        reg.dob = ($("#f-b") || {}).value || "";
        reg.tshirt = ($("#f-t") || {}).value || "M";
        reg.dupr = ($("#f-d") || {}).value || "";
        const fem = $$("[data-act=ch]").find((b) => b.getAttribute("aria-pressed") === "true");
        reg.gender = fem && fem.textContent.trim() === "Female" ? "F" : "M";
        if (!reg.name.trim()) throw new Error("Enter your full name");
        const me = window.__FLX_ME || {};
        const sameVerified = me.loggedIn && me.phoneVerified && String(me.phone || "").replace(/^\+91/, "") === reg.phone.replace(/\D/g, "").slice(-10);
        if (sameVerified) {
          if (window.__FLX_STATE) window.__FLX_STATE.reg.skipOtp = true;
          return;
        }
        await api("auth/otp", { phone: reg.phone, channel: "whatsapp", role: "player", purpose: "register" });
        toast("6-digit verification code sent on WhatsApp");
      }
      if (step === 3) {
        await api("auth/verify", {
          phone: reg.phone, code: otp(), name: reg.name, email: reg.email,
          gender: reg.gender, ...(reg.dob ? { dob: reg.dob } : {}),
        });
        await syncMe();
        toast("Mobile verified on WhatsApp");
      }
      if (step === 4) {
        reg.partnerName = ($("#f-pn") || {}).value;
        reg.partnerPhone = ($("#f-pp") || {}).value;
        reg.teamName = ($("#f-tn") || {}).value;
        const fp = $("#f-fp") || $$(".opt input[type=checkbox]").find(Boolean);
        reg.findPartner = !!(fp && fp.checked);
      }
    });
    wrap("pay", async () => {
      if (!$("#f-ok").checked) return true;
      const t = parse().arg;
      const res = await api("entries", {
        tournament: t, category: reg.cat, partnerName: reg.partnerName, partnerPhone: reg.partnerPhone,
        teamName: reg.teamName, findPartner: reg.findPartner, rulesAccepted: true,
        answers: { email: reg.email, dob: reg.dob, tshirt: reg.tshirt, dupr: reg.dupr, gender: reg.gender },
      });
      if (window.__FLX_STATE) window.__FLX_STATE.reg.lastReceipt = res;
      if (!res.order) {
        await syncMe();
        if (window.__FLX_STATE) window.__FLX_STATE.reg.step = 6;
        toast(res.status === "waitlist" ? "Added to waitlist" : res.status === "review" ? "Entry submitted for review" : "Entry confirmed");
        render(); scrollTo(0, 0);
        return false;
      }
      await loadScript("https://checkout.razorpay.com/v1/checkout.js");
      await new Promise((resolve, reject) => {
        const rz = new window.Razorpay({
          key: res.keyId, order_id: res.order.id, amount: res.order.amount, currency: "INR",
          name: "Flexon Ventures", description: res.description, prefill: { contact: reg.phone, email: reg.email, name: reg.name },
          handler: (p) => api("payments/verify", p).then(resolve, reject),
          modal: { ondismiss: () => reject(new Error("Payment cancelled")) },
        });
        rz.on("payment.failed", (r) => reject(new Error(r.error.description)));
        rz.open();
      });
      await syncMe();
      if (window.__FLX_STATE) window.__FLX_STATE.reg.step = 6;
      toast("Payment successful");
      render(); scrollTo(0, 0);
      return false;
    });
    wrap("follow", (a) => api("follows", { match: a.dataset.id, toggle: true }));
    wrap("followt2", (a) => api("follows", { tournament: a.dataset.id, categories: $$("input[name=fc]:checked").map((i) => i.value) }));
    wrap("unfollowt", (a) => api("follows", { tournament: a.dataset.id, remove: true }));
    wrap("logout", async () => {
      await api("auth/logout", {});
      window.__FLX_ME = { loggedIn: false };
    });

    // Account setup: verify mobile on WhatsApp for users who logged in with email, and load live tournament details
    window.__FLX_DETAIL = window.__FLX_DETAIL || {};
    const prevAfter = X.App.after;
    X.App.after = (r) => {
      prevAfter && prevAfter(r);
      if (r && r.name === "me") {
        verifyCard();
        // Captain access and profile can change while the page is open (organiser upgrade/pause):
        // refresh every time the player comes to their profile (not on re-renders while already there)
        if (live && X.App.__lastRoute !== "me") syncMe();
      }
      X.App.__lastRoute = r && r.name;
      if (live && r && r.name === "t" && r.arg && !window.__FLX_DETAIL[r.arg]) {
        window.__FLX_DETAIL[r.arg] = { loading: true };
        api("tournaments/" + r.arg + "/live").then((d) => { window.__FLX_DETAIL[r.arg] = d; render(); }).catch(() => {});
      }
    };
    if (parse().name === "me") setTimeout(verifyCard, 0);
    // Verify-mobile card. Its state lives outside the DOM so a re-render (profile refresh) never resets
    // a half-finished verification; one card at a time even when several renders race.
    const vp = { phone: "", sent: false, code: "", building: false };
    async function verifyCard() {
      if (!live || $("#vp-card") || vp.building) return;
      vp.building = true;
      try {
        const me = window.__FLX_ME && window.__FLX_ME.loggedIn !== undefined ? window.__FLX_ME : await api("auth/me").catch(() => null);
        const host = $("#app .page");
        if (!me || !me.loggedIn || me.phoneVerified || !me.otpRequired || !host || $("#vp-card") || parse().name !== "me") return;
        if (!vp.phone) vp.phone = String(me.phone || "").replace(/^\+91/, "");
        const card = document.createElement("div"); card.id = "vp-card"; card.className = "note warn"; card.style.cssText = "display:block;margin:14px 0";
        card.innerHTML = '<b>Verify your mobile on WhatsApp</b><p class="muted" style="margin:4px 0 10px;font-size:13px">We send a 6-digit code on WhatsApp. Needed to enter tournaments and receive team invites.</p>' +
          '<div id="vp-step1"' + (vp.sent ? " hidden" : "") + '><div class="phone"><span>+91</span><input id="vp-p" class="inp" inputmode="numeric" maxlength="10" placeholder="98300 00000" autocomplete="tel-national"></div>' +
          '<button class="btn full" id="vp-send" style="margin-top:8px">Send code on WhatsApp</button></div>' +
          '<div id="vp-step2"' + (vp.sent ? "" : " hidden") + '><p class="muted" style="margin:0 0 8px;font-size:13px">Code sent to +91 <span id="vp-to"></span>. <button class="lnk" id="vp-change" type="button">Change number</button></p><input id="vp-c" class="inp" inputmode="numeric" maxlength="6" placeholder="6-digit code" autocomplete="one-time-code" style="text-align:center;letter-spacing:.4em">' +
          '<button class="btn full" id="vp-ok" style="margin-top:8px">Verify mobile</button></div>';
        host.insertBefore(card, host.children[2] || null);
        $("#vp-p").value = vp.phone; $("#vp-c").value = vp.code; $("#vp-to").textContent = vp.phone;
        $("#vp-p").oninput = (e) => { vp.phone = e.target.value; };
        $("#vp-c").oninput = (e) => { vp.code = e.target.value; };
        $("#vp-change").onclick = () => { vp.sent = false; vp.code = ""; $("#vp-step1").hidden = false; $("#vp-step2").hidden = true; };
        let busy = false;
        $("#vp-send").onclick = async () => { if (busy) return; busy = true; try { vp.phone = $("#vp-p").value; await api("auth/phone", { phone: vp.phone }); vp.sent = true; $("#vp-to").textContent = vp.phone; $("#vp-step1").hidden = true; $("#vp-step2").hidden = false; toast("Code sent on WhatsApp"); } catch (e) { toast(e.message); } finally { busy = false; } };
        $("#vp-ok").onclick = async () => { if (busy) return; busy = true; try { await api("auth/phone", { phone: vp.phone, code: $("#vp-c").value }, "PUT"); Object.assign(vp, { sent: false, code: "" }); card.remove(); await syncMe(); toast("Mobile verified on WhatsApp"); } catch (e) { toast(e.message); } finally { busy = false; } };
      } finally { vp.building = false; }
    }
    if ("Notification" in window && F.vapidKey) setTimeout(subscribePush, 4000);
  }

  /* ------------------------------------------------------------- organiser + referee */
  if (isAdmin) {
    let email = "";
    const tournamentOf = (m) => (m && m.t) || (X.T.find((t) => t.status === "live") || X.T[0]).id;
    wrap("gsend", async () => { email = ($("#g-e") || $("input[type=email]") || {}).value; await api("auth/otp", { email, role: "organiser" }); });
    wrap("gin", async () => { await api("auth/verify", { email, code: otp(), role: "organiser" }); });
    wrap("gpw", async () => { const r = await api("auth/password", { email: ($("#g-e") || {}).value, password: ($("#g-pw") || {}).value, role: "organiser" }); window.__FLX_ME_NAME = r && r.name; });
    // Already signed in as organiser/admin (e.g. from the console)? Skip the login gate.
    (async () => {
      if (!live || !X.App.signIn) return;
      let me; try { me = await api("auth/me"); } catch { return; }
      if (me.loggedIn && (me.role === "organiser" || me.role === "admin")) X.App.signIn(me.name);
    })();
    wrap("rin", async () => {
      const court = +(($$("[data-act=rcourt]").find((b) => b.getAttribute("aria-pressed") === "true") || {}).dataset || {}).v || 1;
      await api("referee/login", { tournament: tournamentOf(), court, pin: otp() });
    });
    wrap("logout", () => api("auth/logout", {}));

    const QK = "flx-rally-queue";
    const load = () => { try { return JSON.parse(localStorage.getItem(QK) || "[]"); } catch { return []; } };
    const save = (q) => { try { localStorage.setItem(QK, JSON.stringify(q)); } catch {} };
    async function flush() {
      let q = load();
      while (q.length && navigator.onLine) {
        try { await api(`matches/${q[0].match}/events`, q[0]); q.shift(); save(q); } catch (e) { break; }
      }
    }
    window.addEventListener("online", flush); setInterval(flush, 5000);
    const push = (ev) => { const q = load(); q.push({ ...ev, clientId: crypto.randomUUID() }); save(q); flush(); };
    wrap("rally", (a) => { push({ match: parse().arg, kind: "rally", winner: +a.dataset.w }); });
    wrap("undo", () => { push({ match: parse().arg, kind: "undo" }); });
    wrap("timeout", (a) => { push({ match: parse().arg, kind: "timeout", side: +(a.dataset.w || 0) }); });
    wrap("lock", async (a) => { await flush(); const m = X.mById(a.dataset.id); await api(`matches/${a.dataset.id}/action`, { action: "lock", games: X.st(m).games }); });
    wrap("start", (a) => api(`matches/${a.dataset.id}/action`, { action: "start" }));
    wrap("moved", () => api(`matches/${parse().arg}/action`, { action: "move", time: $("#mv-t").value, court: +$("#mv-c").value.replace(/\D/g, "") }));
    wrap("wo", (a) => api(`matches/${a.dataset.id}/action`, { action: "walkover", winner: +a.dataset.w }));
    wrap("approve", (a) => api(`entries/${a.dataset.id}`, { action: "approve" }, "PATCH"));
    wrap("reject", (a) => api(`entries/${a.dataset.id}`, { action: "reject" }, "PATCH"));
    wrap("refund", (a) => api(`refunds/${a.dataset.id}`, { action: "process" }));
  }

  /* ------------------------------------------------------------- realtime scores */
  if (live && F.supabaseUrl && F.supabaseAnonKey) {
    loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js").then(() => {
      const sb = window.supabase.createClient(F.supabaseUrl, F.supabaseAnonKey);
      const byUuid = (id) => M.find((m) => m.uuid === id);
      const scoringHere = () => /^score$/.test(parse().name);
      sb.channel("live-scores")
        .on("postgres_changes", { event: "*", schema: "public", table: "rally_events" }, (p) => {
          const m = byUuid((p.new || p.old).match_id); if (!m || scoringHere()) return;
          api(`matches/${m.id}`).then((d) => { m.log = d.log; m.status = d.status; m.games = d.games; render(); });
        })
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "matches" }, (p) => {
          const m = byUuid(p.new.id); if (!m) return;
          Object.assign(m, { status: p.new.status, games: p.new.games, court: p.new.court_no });
          if (p.new.scheduled_at) m.time = new Date(p.new.scheduled_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toUpperCase();
          if (!scoringHere()) render();
        })
        .subscribe();
    });
  }

  function loadScript(src) {
    return new Promise((ok, no) => { if ([...document.scripts].some((s) => s.src === src)) return ok();
      const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("Could not load " + src)); document.head.appendChild(s); });
  }
  async function subscribePush() {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (Notification.permission === "default") return;
      if (Notification.permission !== "granted") return;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: F.vapidKey });
      await api("push", sub.toJSON());
    } catch {}
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
})();
