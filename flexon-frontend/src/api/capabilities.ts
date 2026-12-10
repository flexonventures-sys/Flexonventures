/**
 * What the backend this build talks to can do yet. The live server has no payment gateway until Razorpay is
 * connected, so fees are taken at the venue there; the mock (and Supabase) take them online.
 */
export const onlinePayments: boolean = process.env.EXPO_PUBLIC_API_ADAPTER !== 'live';
