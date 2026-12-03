/**
 * SEC-12: the privacy notice at each point where personal data is collected, and the /privacy view.
 * A plain statement of what the web app does; it needs Flexon's legal review before launch and makes no
 * legal claims of its own.
 */
export const privacyCopy = {
  notice: {
    login: 'We use your mobile number or email only to send your login code and keep you logged in.',
    entry: 'Your details go to the organiser of this tournament to run your entry. Only organisers see your mobile number.',
    enquiry: 'Flexon uses these details only to answer your enquiry.',
  },
  link: 'Privacy',
  // Starts with the visible word, so a voice user who says "Privacy" reaches it (WCAG 2.5.3).
  linkLabel: 'Privacy: how FLEXON uses your details',
  pageTitle: 'Privacy, FLEXON',
  title: 'Privacy',
  draft: 'Draft for Flexon’s legal review. It describes what the web app does today and is not yet a legal policy.',
  sections: [
    {
      title: 'What we collect and why',
      lines: [
        'Log in: your mobile number or email, to send a one-time code and keep you logged in.',
        'Tournament entries: your name, mobile number and the details the organiser asks for on the entry form, to run your entry, the draw, the schedule and your receipts.',
        'Enquiries about builds, events and venues: your name, mobile number, email and message, so Flexon can answer you.',
        'Matches you follow: which matches and tournaments, to send you the alerts you asked for.',
      ],
    },
    {
      title: 'Who sees what',
      lines: [
        'Everyone: your name, area, Flexon rating, results and the tournaments you played, on your public profile.',
        'Organisers only: your mobile number, email, date of birth and the other entry form answers.',
        'Team owners: the mobile numbers of their own squad.',
        'Nobody sees your login code.',
      ],
    },
    { title: 'How long we keep it', lines: ['To be confirmed by Flexon.'] },
    { title: 'Questions and requests', lines: ['Contact details to be added by Flexon.'] },
  ],
} as const;
