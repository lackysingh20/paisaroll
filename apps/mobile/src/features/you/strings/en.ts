/**
 * You: P-You, P-ProfileEdit, P-PhoneChange, P-Reminders, P-Privacy, P-Export, P-Delete, P-Help,
 * P-FAQ, P-Legal and P-Referral (PRD §9.8, §10). Sources in the comments; every key marked PROPOSED
 * is new wording waiting for the copy review (status file, PROPOSED table).
 */
export const youEn = {
  close: 'Close',
  back: 'Back',
  retry: 'Try again',
  error: 'Something went wrong on our side. Try again in a moment.',
  needsInternet: 'Needs internet',
  offlineAction: 'You’re offline. Connect to the internet and try again.',
  offlineSaved: 'You’re offline. Showing what we had saved.',
  offlineNoCopy: 'You’re offline. Connect to the internet to see this.',

  // PRD §10.2.
  you: {
    title: 'You',
    edit: 'Edit',
    editA11y: 'Edit your profile',
    noName: 'Add your name', // PROPOSED
    // interaction-pass YO1, PROPOSED group names.
    groups: { money: 'Your money', habits: 'Habits', app: 'App' },
    rows: {
      level: 'Your level',
      planInputs: 'Plan inputs',
      salary: 'Salary and salary date',
      goals: 'My goals',
      bills: 'Bills & EMIs',
      categories: 'Categories',
      rewards: 'Rewards',
      invite: 'Invite friends',
      reminders: 'Reminders',
      haptics: 'Haptics',
      appearance: 'Appearance',
      appearanceValue: 'Follows your phone',
      privacy: 'Privacy & consents',
      help: 'Help',
      emi: 'Tools: EMI calculator',
      legal: 'About & legal',
    },
    logOut: 'Log out',
    logOutSheet: {
      title: 'Log out of PaisaRoll?', // PROPOSED
      body: 'Your data stays safe in your account. Log in again with your mobile number any time.', // PROPOSED
      cancel: 'Stay logged in', // PROPOSED
      confirm: 'Log out',
    },
    logOutUnsynced_one:
      '{{count}} change hasn’t synced yet. Logging out now removes it from this phone.', // PROPOSED (offline-sync §12): a change, since goal deposits and no-spend marks wait too
    logOutUnsynced_other:
      '{{count}} changes haven’t synced yet. Logging out now removes them from this phone.', // PROPOSED
    footer: 'Version {{version}} · Support ID {{supportId}}',
    footerA11y: 'Version {{version}}. Support ID {{spelled}}',
  },

  // PRD §10.3.
  profile: {
    title: 'Edit profile',
    name: 'Name',
    nameError: 'Use 2 to 50 letters, starting with a letter.', // PROPOSED (contract UpdateMeRequest)
    email: 'Email',
    optional: '(optional)',
    emailError: 'Check the email address. It should look like name@example.com.', // PROPOSED
    mobile: 'Mobile number',
    save: 'Save',
    saved: 'Profile saved', // PROPOSED
  },
  phone: {
    title: 'Change mobile number',
    body: 'We’ll send a code to your new number to check it’s yours.', // PROPOSED
    label: 'New mobile number',
    invalid: 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.', // PROPOSED (SH §4.2)
    sendCode: 'Send code',
    inUse: 'This number is already linked to an account. Contact support.', // PRD §10.3
    same: 'That’s the number you use now. Enter a different one.', // PROPOSED
    done: 'Mobile number changed', // PROPOSED
  },

  // Shared by phone change, export and delete (auth-sessions.md "Fresh OTP proof").
  otp: {
    confirmNumber: 'Your mobile number',
    confirmHelper: 'Type the number on your account ({{masked}}) and we’ll send a code to it.', // PROPOSED: the app only knows the masked number
    notYours: 'That isn’t the number on your account.', // PROPOSED
    sentTo: 'Enter the 6-digit code sent to {{phone}}', // PROPOSED
    code: 'Code',
    resend: 'Send a new code',
    resendIn: 'Send a new code in {{time}}',
    resendInA11y_one: 'Send a new code in {{count}} second', // PROPOSED spoken form
    resendInA11y_other: 'Send a new code in {{count}} seconds',
  },

  // PRD §10.4; notifications.md §1.3.
  reminders: {
    title: 'Reminders',
    master: 'Reminders',
    masterHelper: 'Turn this off to stop all reminders.', // PROPOSED
    daily: 'Daily log reminder',
    dailyTime: 'Remind me at',
    pickTime: 'Pick a time', // PROPOSED
    checkin: 'Weekly check-in',
    salaryDay: 'Salary day and monthly read',
    goalsLevels: 'Goals, levels and insights',
    coinsInvites: 'Coins and invites',
    bills: 'Bill reminders',
    billsHelper: 'You can turn reminders off for one bill in Bills & EMIs.', // PROPOSED (SH §11.4)
    alwaysOn: 'Login codes, security and privacy messages are always sent.', // PROPOSED (notifications.md §1.1)
    footnote:
      'At most 2 reminders a day, plus any bill reminders you set. Never between 10pm and 8am. Notifications never show your balance or salary.',
    osOff:
      'Notifications are off for PaisaRoll in your phone settings, so reminders can’t reach you.', // PROPOSED (notifications.md G10)
    openSettings: 'Open settings',
    withdrawn: 'Reminders are off. You can turn them back on here any time.', // consents §4.9
    channel: 'Reminders', // Android channel name; same as P-NotifPrime's
  },

  // PRD §10.5; consents §4.8–4.9.
  privacy: {
    title: 'Privacy & consents',
    agreedHeader: 'What you agreed to',
    consent: {
      terms_privacy: 'Terms and privacy',
      account_updates: 'Account messages',
      reminders: 'Reminders',
      analytics: 'Help improve the app (analytics)', // PROPOSED
      parser_improvement: 'Improve how we read your typed spends', // PROPOSED
      marketing: 'Product news',
    },
    required: 'Needed for your account',
    meta: 'Version {{version}} · {{date}}',
    requiredSheet: {
      title: 'Needed for your account', // PROPOSED
      body: 'These are needed to run your account. To stop them, delete your account.',
      keep: 'Keep my account',
      delete: 'Delete my account',
    },
    withdrawn: {
      reminders: 'Reminders are off. You can turn them back on here any time.',
      analytics:
        'Analytics is off. We’ve stopped sending usage events and will delete the ones linked to your account.',
      parser_improvement:
        'Done. We won’t save your corrections from now on. Examples already saved can’t be linked to you.',
      marketing: 'Product news is off.', // PROPOSED
    },
    granted: 'Turned on', // PROPOSED
    statementsHeader: 'Statements you shared',
    statementsEmpty: 'You haven’t shared a statement.', // PROPOSED
    statementLine: '{{bank}} · shared {{date}}',
    statementLineA11y: '{{bank}}, shared {{date}}', // PROPOSED spoken form
    statementPeriod: '{{from}} to {{to}}',
    statementStatus: {
      parsed: 'Read, not added yet', // PROPOSED
      applied: 'Added to your spends', // PROPOSED
      failed: 'Couldn’t be read', // PROPOSED
      data_deleted: 'Data deleted', // PROPOSED
    },
    unknownBank: 'Bank statement', // PROPOSED
    deleteStatement: 'Delete data from this statement',
    deleteStatementA11y: 'Delete data from this statement: {{statement}}', // PROPOSED spoken form
    deleteStatementSheet: {
      title: 'Delete this statement’s data?', // PROPOSED
      body: 'Delete the spends and bills that came from this statement? Your other entries stay.',
      cancel: 'Cancel',
      confirm: 'Delete',
    },
    statementDeleted: 'Deleted the data from this statement', // PROPOSED
    yourDataHeader: 'Your data', // PROPOSED
    download: 'Download my data',
    delete: 'Delete my account',
    shareHeader: 'Who we share with',
    shareBody: 'These companies help us run PaisaRoll. They only get what they need for their job.', // PROPOSED
    processors: {
      gcp: 'Google Cloud: hosts the app and your data in India',
      msg91: 'MSG91: sends login codes by SMS',
      whatsapp: 'Meta (WhatsApp): login codes as a backup, and support chats',
      expo: 'Expo: delivers notifications and app updates',
      fcm: 'Google Firebase: delivers notifications on Android',
      apns: 'Apple: delivers notifications on iPhone',
      sentry: 'Sentry: crash reports, with personal details removed',
      posthog: 'PostHog: app usage, only if you allow analytics',
      integrity: 'Google Play Integrity and Apple App Attest: device checks that stop fraud',
      referrer: 'Google Play Install Referrer: tells us which invite link brought you',
    }, // PROPOSED wording; list from dpdp.md §7 (active in V1)
    contactHeader: 'Privacy contact',
    contactBody:
      'Questions or complaints? Write to our Grievance Officer at {{email}}. If you’re not happy with our answer, you can complain to the Data Protection Board of India.', // consents §4.1
    nominate:
      'To nominate someone to use these rights for you if you die or can’t act, write to our Grievance Officer.', // consents §4.1; PRD §10.5 item 7
    contactA11y: 'Email the Grievance Officer', // PROPOSED
    dataPromise:
      'We never ask for your net-banking password, card PIN or UPI PIN, and we never sell your data.', // DIS-10
  },

  // PRD §10.6.
  export: {
    title: 'Download my data',
    body: 'You’ll get a file with your profile, plan, spends, goals and the consents you gave. It explains your result in words.', // PROPOSED (PRD §10.6)
    request: 'Request my data',
    requested: 'We’ll have it ready within 72 hours.',
    readyBy: 'Ready by {{date}}', // PROPOSED
    ready: 'Your data is ready.', // PROPOSED
    download: 'Download',
    downloadUntil: 'You can download it until {{date}}.', // PROPOSED
    expired: 'That download has expired. You can ask for a new one.', // PROPOSED
    requestAgain: 'Request my data again', // PROPOSED
    confirm: 'Request my data',
  },

  // PRD §10.7; conflict-log 62.
  delete: {
    title: 'Delete my account',
    whatHeader: 'What happens', // PROPOSED
    switchedOff: 'Your account is switched off at once and you’re logged out on every phone.', // PROPOSED
    erased: 'On day 30 we erase your profile, plan, spends, goals and bills.', // PROPOSED
    keep: 'Changed your mind? Log in with the same number within 30 days and choose Keep my account.', // PROPOSED
    kept: 'The law makes us keep a record of the consents you gave for 3 years after your account closes.', // PROPOSED (consents §6)
    coins: 'Your coins are gone once the account is erased.', // PROPOSED
    unsynced_one:
      '{{count}} change on this phone hasn’t synced yet. It won’t be saved if you delete now.', // PROPOSED (offline-sync §12): a change, since goal deposits and no-spend marks wait too
    unsynced_other:
      '{{count}} changes on this phone haven’t synced yet. They won’t be saved if you delete now.', // PROPOSED
    continue: 'Delete my account',
    sheet: {
      title: 'Delete your account?', // PROPOSED
      body: 'You’ll be logged out now. Everything is erased in 30 days unless you log in and keep it.', // PROPOSED
      cancel: 'Keep my account',
      confirm: 'Delete my account',
    },
  },

  // PRD §10.8.
  help: {
    title: 'Help',
    whatsapp: 'Chat on WhatsApp',
    whatsappMessage: 'Hi, my PaisaRoll support ID is {{id}}',
    call: 'Call us',
    hours: 'We’re available 9 am – 9 pm.', // PROPOSED; E3 (conflict-log 107)
    outsideHours: 'We’re available 9 am – 9 pm. You can still message us on WhatsApp.', // E3
    noContact: 'Support contacts will be here soon. Meanwhile, write to {{email}}.', // PROPOSED: no number published in /config yet
    faqHeader: 'Questions people ask', // PROPOSED
    search: 'Search questions', // PROPOSED
    noResults: 'No questions match “{{query}}”.', // PROPOSED
    supportId: 'Your support ID: {{id}}',
    supportIdA11y: 'Your support ID: {{spelled}}',
    contactUs: 'Still stuck? Contact us', // PROPOSED
    notFound: 'We couldn’t find that question.', // PROPOSED
  },

  /**
   * PROPOSED: FAQ articles bundled with the app until the app can read `content` (kind `faq`):
   * there's no app-facing content route in the contract yet (status file, requests). Answers repeat
   * rules already in the docs (DIS-1, DIS-8, DIS-10, PRD §10.4–§10.7, offline-sync).
   */
  faq: {
    'not-a-bank': {
      q: 'Is PaisaRoll a bank?',
      a: 'No. PaisaRoll is a money-habits coach. It is not a bank, NBFC or SEBI-registered investment adviser, and nothing in the app is investment advice.',
    },
    'no-passwords': {
      q: 'Will you ask for my bank password or PIN?',
      a: 'Never. We never ask for your net-banking password, card PIN or UPI PIN, and we never sell your data. If someone asks for these in our name, don’t share them.',
    },
    offline: {
      q: 'Can I add spends without internet?',
      a: 'Yes. Spends you add offline are saved on your phone and sync when you’re back online. Some changes, like your profile and consents, need internet.',
    },
    coins: {
      q: 'What are coins for?',
      a: 'Coins reward your habits. Use them for streak freezes and themes. Coins have no cash value. They can’t be bought, sold, transferred or swapped for money, and they expire 12 months after you earn them.',
    },
    reminders: {
      q: 'How do I change my reminders?',
      a: 'Go to You, then Reminders. You can pick the time of the daily reminder or turn any reminder off. We send at most 2 reminders a day, plus any bill reminders you set, and never between 10pm and 8am.',
    },
    'download-data': {
      q: 'How do I get a copy of my data?',
      a: 'Go to You, then Privacy & consents, then Download my data. We’ll ask for a code sent to your number, and your file will be ready within 72 hours.',
    },
    'delete-account': {
      q: 'How do I delete my account?',
      a: 'Go to You, then Privacy & consents, then Delete my account. Your account is switched off at once and erased on day 30. Log in with the same number before then to keep it.',
    },
  },

  // PRD §10.9.
  legal: {
    title: 'About & legal',
    terms: 'Terms of Use',
    privacy: 'Privacy Policy',
    grievance: 'Grievance redressal',
    disclaimer: 'Disclaimer',
    opensInBrowser: 'Opens in the browser. Needs internet.', // PROPOSED
    disclaimerText:
      'PaisaRoll is a money-habits coach. It is not a bank, NBFC or SEBI-registered investment adviser, and nothing in the app is investment advice.', // DIS-1
    version: 'Version {{version}}',
    licences: 'Open-source licences', // PRD §10.9
  },

  // PRD §10.9 "open-source licences": the list made by scripts/licences.mjs.
  licences: {
    title: 'Open-source licences',
    art: 'Art and animation', // the batch 7 brief, lane A
    intro: 'PaisaRoll is built with these open-source packages. Tap one to read its licence.', // PROPOSED
    noText: 'This package doesn’t include its licence text. Its licence is {{licence}}.', // PROPOSED
  },

  // PRD §9.8.
  invite: {
    title: 'Invite friends',
    codeLabel: 'Your invite code',
    codeA11y: 'Your invite code, {{spelled}}',
    copy: 'Copy', // PRD §9.8 code card "Copy"
    copyA11y: 'Copy your invite code', // PROPOSED
    copied: 'Code copied', // PROPOSED toast
    how: 'Earn {{coins}} coins when a friend finishes setting up PaisaRoll. Up to 5 a month.',
    capReached:
      'You’ve earned coins for 5 friends this month. Friends who join now count from the 1st.', // PROPOSED (PRD §9.10 AC8)
    shareWhatsapp: 'Share on WhatsApp',
    share: 'Share',
    shareMessage: 'I use PaisaRoll to see where my salary goes. Try it: {{link}}', // PROPOSED
    statusHeader: 'Your invites', // PROPOSED
    status: {
      joined: 'Joined',
      finishingSetup: 'Finishing setup',
      rewarded: 'Rewarded',
      notEligible: 'Not eligible',
    },
    empty: 'No invites yet. Share your code with a friend whose salary disappears by the 20th.',
    coinsNote: 'Coins have no cash value.', // PROPOSED short form of DIS-8
    // notifications.md I09, split into a heading and a line (PROPOSED split).
    sheet: {
      title: 'Know someone whose salary disappears by the 20th?',
      body: 'Invite them and earn {{coins}} coins when they set up.',
      invite: 'Invite friends', // P-You row (PRD §10.2)
      notNow: 'Not now', // copy-style §6 neutral choice
    },
  },
} as const;
