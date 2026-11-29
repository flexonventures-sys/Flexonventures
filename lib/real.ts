// "Real" data filters for organiser pickers: seed/test logins and test tournaments are excluded.
export const TEST_EMAIL = /@(.+\.)?(test|invalid|example)$|^e2e\./i;
export const isTestAccount = (email?: string | null) => !!email && TEST_EMAIL.test(email.trim());

/** Registration keys answered from the player profile; never asked as questions. */
export const PROFILE_KEYS = new Set(["name", "phone", "email", "dob", "age", "gender", "sex", "dupr", "dupr_id", "dupr_singles", "dupr_doubles", "rating"]);

/** WhatsApp verification switch. Off (default) = open registration with mobile + password; set REGISTRATION_OTP=on to require codes again. */
export const OTP_REQUIRED = process.env.REGISTRATION_OTP === "on";
