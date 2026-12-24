/**
 * Sign-in strings. The consent notice is consents.md §4.1 and needs legal review before release
 * (master plan §8); the rest is PLACEHOLDER copy until it is checked against copy-style.md.
 */
export const authEn = {
  close: 'Close',
  needsInternet: 'Needs internet', // PRD §3.2
  // copy-style.md §9.2.
  errors: {
    generic: 'Something went wrong on our side. Try again in a moment.',
    network: "You're offline. Connect to the internet to continue.",
    timeout: 'This is taking longer than usual. Try again.',
  },
  phone: {
    // PRD v1 §5.2.
    title: 'Enter your mobile number',
    loginTitle: 'Welcome back',
    body: "We'll send a code to save your plan.",
    label: 'Mobile number',
    // copy-style §7 DIS-10
    dis10:
      'We never ask for your net-banking password, card PIN or UPI PIN, and we never sell your data.',
    invalid: 'Enter a valid 10-digit mobile number',
    submit: 'Send code',
    offline: 'Needs internet to send your code.', // PRD §5.2
  },
  otp: {
    title: 'Enter the code',
    body: 'We sent it to {{phone}}.',
    label: 'One-time code, 6 digits',
    resendIn: "Didn't get it? Resend in {{time}}",
    resendInA11y_one: "Didn't get it? Resend in {{count}} second",
    resendInA11y_other: "Didn't get it? Resend in {{count}} seconds",
    resendReady: 'You can resend the code now',
    resend: 'Resend code',
    whatsapp: 'Get the code on WhatsApp',
    changeNumber: 'Change number',
  },
  consents: {
    // The notice is consents.md §4.1 (Draft 2), word for word: legal review before release.
    title: 'Before we save your plan',
    intro:
      "PaisaRoll is run by {{company}}. This notice explains what we use to run your account, and why. It's separate from our Terms.",
    /** PLACEHOLDER until accounts-checklist item 1 names the company. */
    company: '<Company legal name>',
    usesHeading: 'What we use, and why',
    uses: {
      phone: {
        what: 'Your mobile number',
        why: 'To send your login code, keep your account secure and send you account messages; product news only if you tick the last box',
      },
      name: { what: 'Your name', why: 'To greet you and label your account' },
      email: {
        what: 'Your email, only if you add it',
        why: 'To contact you about your account',
      },
      ageCity: {
        what: 'Your age and city',
        why: 'To compare your plan with typical costs for your age and city. You must be 18 or older',
      },
      answers: {
        what: 'Your salary, expenses, savings, investments, loans and insurance answers ("Not sure" is fine)',
        why: 'To build your monthly plan, your money level and your next steps',
      },
      tracking: {
        what: 'Spends, income, balance, goals and bills you add',
        why: 'To track your month, show insights and send reminders you set up',
      },
      rewards: {
        what: 'Coins, streaks, badges and referral codes',
        why: 'To run rewards and stop reward fraud',
      },
      device: {
        what: 'Phone details (model, system, app version, an app-made device ID) and network address',
        why: 'To keep one active device, stop fraud and fix crashes',
      },
    },
    neverHeading: 'What we never ask for',
    never:
      "Your net-banking password, card PINs, UPI PINs, your SMS, contacts, photos or your phone's location.",
    whereHeading: 'Where your data goes',
    where:
      'We store it in India (Google Cloud, Mumbai). A few service providers handle small parts for us:',
    processors: {
      codes: 'Login codes: MSG91, WhatsApp',
      notifications: 'Notifications: Expo, Google, Apple',
      crashes: 'Crash reports: Sentry, without your name or number',
    },
    whereMore: "The full list is in our Privacy Policy. We don't sell your data.",
    howLongHeading: 'How long',
    howLong:
      'While your account is open. If you delete it, we switch it off at once and erase your data after 30 days, except a few records we keep for a set time to meet legal duties and stop fraud (listed in our privacy policy). Until then you can sign in and keep your account.',
    choicesHeading: 'Your choices',
    choices:
      "In You → Privacy & consents you can see, correct, download or delete your data and withdraw consent at any time. To nominate someone to use these rights for you if you die or can't act, write to our Grievance Officer. Withdrawing doesn't undo what was already done.",
    questionsHeading: 'Questions or complaints',
    questions:
      "Contact our Grievance Officer, {{officer}}, at grievance@paisaroll.com. If you're not happy with our answer, you can complain to the Data Protection Board of India.",
    /** PLACEHOLDER until accounts-checklist item 17 names the Grievance Officer. */
    officer: '<name>',
    readTerms: 'Read the Terms of Use',
    readPrivacy: 'Read the Privacy Policy',
    age: "I'm 18 or older.",
    terms:
      'I agree to the Terms of Use, and I consent to PaisaRoll using my details as described above.',
    updates: 'Send me account messages, like login codes and security alerts, by SMS and WhatsApp.',
    /** consents.md §4.6 (Proposed copy). */
    marketing:
      'Send me PaisaRoll news about new features by SMS, WhatsApp, push or email. You can stop any time.',
    /** PROPOSED copy: names the three required ticks (conflict-log 107, M19). */
    hint: "Tick all three to continue: I'm 18 or older, the Terms of Use, and account messages.",
    /** consents.md §9, item 2: shown when the 18+ tick is taken away. */
    adultsOnly: 'PaisaRoll is for people 18 and over.',
    inviteToggle: 'Have an invite code?',
    inviteLabel: 'Invite code',
    inviteApplied: 'Invite code applied: {{code}}',
    inviteInvalid: "That code didn't work. You can carry on without it.",
    optional: '(optional)',
    submit: 'Continue',
  },
  profile: {
    title: 'What should we call you?',
    nameLabel: 'Your name',
    nameInvalid: 'Use 2 to 50 letters and spaces',
    emailLabel: 'Email',
    emailInvalid: 'Enter a valid email, or leave it empty',
    submit: 'Continue', // PRD §5.5; conflict-log 107 K3
  },
} as const;
