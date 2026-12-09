/**
 * Copy of the FLEXON home (`/`), the three information views (`/builds`, `/events`, `/venues`), the enquiry
 * form and the organiser's enquiry list. Sentence case, Indian formats, "web app", never "app".
 *
 * Facts only from the documents: the four pillar lines are `reference/docs/ecosystem.jpg` (Play's line without
 * "App", D-32; the home reads the organiser's edited lines from `site.getHome`); L-01 makes Builds, Events and Venues information and enquiry only. Nothing here names
 * a client, a price, a number or a testimonial that the documents do not give.
 */
export type ServicePillar = 'builds' | 'events' | 'venues';
export type PillarKey = 'play' | ServicePillar;

export const eco = {
  pageTitle: {
    home: 'FLEXON, the sports ecosystem',
    builds: 'FLEXON BUILDS',
    events: 'FLEXON EVENTS',
    venues: 'FLEXON VENUES',
    enquiries: 'Enquiries, organiser view',
  },

  /** The four pillars: title, the one line from ecosystem.jpg, what kind of pillar it is, its action. */
  pillars: {
    play: {
      title: 'FLEXON PLAY',
      line: 'Tournaments, player profiles, registrations, live scores and rankings.',
      kind: 'The product',
      action: 'Open FLEXON PLAY',
    },
    builds: {
      title: 'FLEXON BUILDS',
      line: 'Sports court construction, design, flooring, lighting and infrastructure.',
      kind: 'Service',
      action: 'Find out more',
      short: 'Builds',
    },
    events: {
      title: 'FLEXON EVENTS',
      line: 'Tournament planning, leagues, competitions and sports events.',
      kind: 'Service',
      action: 'Find out more',
      short: 'Events',
    },
    venues: {
      title: 'FLEXON VENUES',
      line: 'Venue listings, court discovery, bookings and venue partnerships.',
      kind: 'Service',
      action: 'Find out more',
      short: 'Venues',
    },
  },
  /** A tile's link name: the title, its status chip if it wears one, the line and the action. */
  pillarLink: (title: string, line: string, action: string, chip: string | null = null) => `${title}. ${chip ? `${chip}. ` : ''}${line} ${action}`,

  home: {
    ecosystem: 'FLEXON, the sports ecosystem',
    /** The scorebug strip beside the mark (D-33). */
    tagline: 'The sports ecosystem',
    /** Each business's status as its tile says it (D-33). */
    status: { active: 'Open now', enquire: 'Taking enquiries', coming_soon: 'Coming soon' },
    /** What a business's tile says on its button, by status (D-31), unless the organiser named it. */
    action: { play: 'Enter PLAY', active: 'Find out more', enquire: 'Enquire', coming_soon: 'Coming soon' },
    businesses: 'The four FLEXON businesses',
    businessesLoading: 'Loading the FLEXON businesses',
    skipIntro: 'Skip intro',
    /** The ticker of live facts from FLEXON PLAY (D-33). */
    ticker: {
      tag: 'FLEXON PLAY',
      label: 'Live at FLEXON PLAY',
      pause: 'Pause',
      play: 'Play',
      pauseLabel: 'Pause the ticker',
      playLabel: 'Play the ticker',
      live: 'Live',
      today: 'Today',
      nextUp: 'Next up',
      entriesOpen: 'Entries open',
      day: (day: string, venue: string) => `${day} · ${venue}`,
      court: (court: number, category: string, round: string) => `Court ${court} · ${category} · ${round}`,
      played: (done: number, of: number) => `${done} of ${of} ${of === 1 ? 'match' : 'matches'} played`,
      startsIn: (name: string, days: number) =>
        `${name} · ${days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}`,
      places: (fee: string | null, left: number) =>
        `${fee ? `${fee} · ` : ''}${left} ${left === 1 ? 'place' : 'places'} left`,
      full: (fee: string | null) => `${fee ? `${fee} · ` : ''}Full`,
    },
    enquiryTitle: 'Send an enquiry',
    enquirySub: 'Courts, events or venues: tell Flexon what you need.',
  },

  /** The three information views. `what` splits each pillar's line into the services it names. */
  views: {
    backHome: 'FLEXON home',
    /** A business the organiser set to Coming soon (D-32): its view says so and offers no form. */
    comingSoon: {
      title: (title: string) => `${title} is coming soon`,
      body: 'It is not open for enquiries yet. The other FLEXON businesses are on the FLEXON home.',
    },
    whatWeDo: 'What we do',
    howItWorks: 'How it works',
    photos: 'Our work',
    photoPlaceholder: 'Photo from Flexon’s projects',
    enquiry: 'Enquiry',
    enquirySub: (short: string) => `Tell Flexon about your plan. The form is set to ${short}; change it if your question is about something else.`,
    steps: [
      { title: 'Tell Flexon what you need', detail: 'Send the form on this view with your name, mobile, email and a few lines about your plan.' },
      { title: 'Your enquiry reaches Flexon', detail: 'It goes to the Flexon team with the service you chose.' },
      { title: 'Flexon gets back to you', detail: 'On the mobile or email you gave.' },
    ],
    builds: {
      intro: 'Flexon builds sports courts: the design, the construction, the floor, the lighting and the infrastructure around them.',
      what: ['Court construction', 'Court design', 'Flooring', 'Lighting', 'Infrastructure'],
    },
    events: {
      intro: 'Flexon plans and runs sports events: tournaments, leagues and competitions.',
      what: ['Tournament planning', 'Leagues', 'Competitions', 'Sports events'],
      playNote: 'Want to play rather than organise? Tournaments open for entry are on FLEXON PLAY.',
      playLink: 'Tournaments on FLEXON PLAY',
    },
    venues: {
      intro: 'Flexon lists venues, helps players find courts, and works with venues as partners.',
      what: ['Venue listings', 'Court discovery', 'Bookings', 'Venue partnerships'],
      note: 'To ask about a venue, a booking, a listing or a partnership, send an enquiry.',
    },
  },

  form: {
    title: 'Enquiry form',
    name: 'Name',
    mobile: 'Mobile',
    email: 'Email',
    emailPlaceholder: 'name@example.com',
    message: 'Message',
    messagePlaceholder: 'What do you need, where, and by when?',
    pillar: 'About',
    send: 'Send enquiry',
    errors: {
      name: 'Enter your name.',
      mobileLength: 'Enter a 10-digit mobile number.',
      mobileStart: 'A mobile number starts with 6, 7, 8 or 9.',
      email: 'Enter an email address like name@example.com.',
      message: 'Write at least 10 characters about what you need.',
      pillar: 'Choose what your enquiry is about.',
      summary: (n: number) => (n === 1 ? 'Check the field marked below.' : `Check the ${n} fields marked below.`),
    },
    failed: 'Your enquiry was not sent. Your details are kept: try again.',
    offline: 'You are offline, so your enquiry was not sent. Your details are kept: try again when you are back online.',
    retry: 'Try again',
    sent: 'Enquiry sent',
    thanks: (name: string) => `Thanks, ${name}.`,
    sentBody: (mobile: string, email: string, title: string) => `Flexon will get back to you on ${mobile} or ${email} about ${title}.`,
    another: 'Send another enquiry',
    whatsapp: 'WhatsApp Flexon',
    call: 'Call Flexon',
  },

  /** Organiser, Setup, Enquiries (ORG-056). */
  enquiries: {
    crumb: 'Setup',
    title: 'Enquiries',
    sub: 'From FLEXON BUILDS, EVENTS and VENUES, newest first.',
    filter: 'Show enquiries about',
    all: 'All',
    empty: 'No enquiries yet. They arrive here from the Builds, Events and Venues views.',
    emptyFiltered: (short: string) => `No enquiries about ${short} yet.`,
    count: (n: number) => `${n} ${n === 1 ? 'enquiry' : 'enquiries'}`,
    loadMore: 'Show more',
    call: (name: string) => `Call ${name}`,
    mail: (name: string) => `Email ${name}`,
    forbidden: 'Enquiries are for organisers only. Log in with an organiser’s work email to see them.',
    error: 'The enquiries did not load.',
    retry: 'Try again',
    loading: 'Loading enquiries',
  },

  /**
   * Flexon's WhatsApp and call number for the enquiry band (ECO-008). No document gives it yet, so the
   * links stay hidden until it is set here as ten digits.
   */
  contactMobile: null as string | null,
};
