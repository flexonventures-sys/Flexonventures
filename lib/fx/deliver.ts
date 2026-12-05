// Login codes of the FLEXON web app leave here, after the call that made them committed.
//   WhatsApp: the code itself, through the Meta Cloud API settings of the console (lib/otp, lib/whatsapp).
//   Email:    the code itself through Resend, in the FLEXON template with the logo (email.ts). Only if Resend refuses,
//             Supabase Auth's email OTP carries a code instead, which auth.verifyCode checks with Supabase (route.ts).
//   SMS:      off until DLT registration (handover C-21): never offered by the login settings.
import { createClient } from "@supabase/supabase-js";
import { getWhatsAppConfig } from "@/lib/otp";
import { sendWhatsAppOtp } from "@/lib/whatsapp";
import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase";
import type { Delivery } from "./engine.mjs";
import { codeEmail, sendEmail } from "./email";

const anon = () => createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });

export async function deliver(deliveries: Delivery[]): Promise<void> {
  // Local end-to-end runs read codes from the store and send nothing.
  if (process.env.FX_NO_DELIVERY === "1") return;
  // Reserved test domains cannot receive mail (RFC 2606); sending would only bounce.
  deliveries = deliveries.filter((d) => !/\.(test|invalid|example|localhost)$/i.test(d.destination));
  await Promise.all(deliveries.map(async (d) => {
    try {
      if (d.channel === "whatsapp") {
        await sendWhatsAppOtp(d.destination, d.code, await getWhatsAppConfig());
      } else if (d.channel === "email") {
        try {
          await sendEmail(d.destination, codeEmail(d.code));
        } catch (error) {
          console.error("Resend refused the code email, using Supabase:", (error as Error).message);
          const { error: sbError } = await anon().auth.signInWithOtp({ email: d.destination, options: { shouldCreateUser: true } });
          if (sbError) throw sbError;
        }
      } else {
        throw new Error("SMS codes are switched off");
      }
    } catch (error) {
      // The view already said "a code is on its way"; the person can resend after the timer.
      console.error(`login code to ${d.channel} failed:`, (error as Error).message);
    }
  }));
}

/** Email logins: whether `code` is the one Supabase Auth sent to `email`. */
export async function emailCodeIsRight(email: string, code: string): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false;
  const { data, error } = await anon().auth.verifyOtp({ email, token: code, type: "email" });
  if (data?.session) await anon().auth.signOut().catch(() => undefined);
  return !error && !!data?.session;
}
