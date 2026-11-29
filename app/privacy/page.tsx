import Link from "next/link";

export const metadata = {
  title: "Privacy & Data Policy · FLEXON",
  description: "Digital Personal Data Protection Act (DPDP) 2023 privacy notice for Flexon Ventures.",
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#0b0d10] text-[#f5f7fa] px-5 py-12">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="flex items-center justify-between border-b border-white/10 pb-5">
          <Link href="/" className="text-sm font-semibold tracking-wider text-lime-400 hover:underline">
            ← Back to FLEXON
          </Link>
          <span className="text-xs uppercase tracking-widest text-white/50">DPDP Act 2023 Notice</span>
        </div>

        <header className="space-y-3">
          <h1 className="text-3xl font-bold tracking-tight">Privacy &amp; Data Protection Policy</h1>
          <p className="text-sm text-white/70">
            Flexon Ventures (&ldquo;FLEXON&rdquo;) processes personal data in accordance with the Digital Personal Data
            Protection Act, 2023 (India).
          </p>
        </header>

        <section className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="text-lg font-semibold text-white">1. Data We Collect &amp; Purpose</h2>
          <ul className="list-disc pl-5 text-sm text-white/80 space-y-1.5">
            <li>
              <strong>Player Accounts &amp; Tournament Entries:</strong> Name, verified WhatsApp mobile number, optional
              email, age/sex (for category eligibility), optional DUPR ID/ratings, and optional profile photo.
            </li>
            <li>
              <strong>Enquiries (Builds, Events, Venues):</strong> Name, phone, optional email, and enquiry message
              submitted to request court construction, corporate/community events, or venue partnerships.
            </li>
            <li>
              <strong>Match &amp; Official Records:</strong> Tournament draws, match scores, standings, and referee audit
              logs.
            </li>
          </ul>
        </section>

        <section className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="text-lg font-semibold text-white">2. Retention &amp; Security</h2>
          <p className="text-sm text-white/80">
            OTP verification codes are stored as cryptographic hashes and expire automatically within 10 minutes.
            Account, match, and enquiry records are retained only as long as necessary to operate tournaments, maintain
            historical match ratings, or respond to your enquiry. All access to staff consoles and private contact
            details is role-restricted and audit-logged.
          </p>
        </section>

        <section className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="text-lg font-semibold text-white">3. Minor / Guardian Consent</h2>
          <p className="text-sm text-white/80">
            Players under 18 years of age participating in junior or open categories must register with verifiable
            parent or legal guardian consent. Organisers may request guardian confirmation before confirming draw
            placement.
          </p>
        </section>

        <section className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="text-lg font-semibold text-white">4. Your Rights (Access, Correction &amp; Erasure)</h2>
          <p className="text-sm text-white/80">
            You may update your profile details anytime from your <Link href="/play#/me" className="text-lime-400 underline">Player Profile</Link>.
            To request a data export, correction of verified records, or account deletion/anonymisation (preserving
            anonymised historical match scorelines where required for tournament integrity), email{" "}
            <a href="mailto:privacy@flexonventures.com" className="text-lime-400 underline">
              privacy@flexonventures.com
            </a>{" "}
            or reach out via your tournament organiser.
          </p>
        </section>
      </div>
    </main>
  );
}
