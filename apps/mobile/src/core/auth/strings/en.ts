/**
 * Sign-in strings. PLACEHOLDER copy until docs/product/copy-style.md lands; the consent wording
 * needs legal review before release (master plan §8).
 */
export const authEn = {
  close: 'Close',
  errors: {
    generic: 'Something went wrong. Please try again.',
    network: "You're offline. Check your connection and try again.",
  },
  phone: {
    title: 'Save your plan',
    body: "We'll text a 6-digit code to your mobile. It keeps your plan safe and lets you sign in again later.",
    label: 'Mobile number',
    helper: 'We never ask for bank passwords or PINs.',
    invalid: 'Enter a valid 10-digit mobile number',
    submit: 'Send code',
  },
  otp: {
    title: 'Enter the code',
    body: 'We sent it to {{phone}}.',
    label: 'One-time code, 6 digits',
    resendIn: "Didn't get it? Resend in {{time}}",
    resendReady: 'You can resend the code now',
    resend: 'Resend code',
    whatsapp: 'Get the code on WhatsApp',
    changeNumber: 'Change number',
  },
  consents: {
    title: 'Before we start',
    body: 'We use your mobile number to sign you in and your answers to build your plan. You can withdraw a consent at any time in You → Privacy.',
    readTerms: 'Read the Terms',
    readPrivacy: 'Read the Privacy Policy',
    terms: 'I agree to the Terms and Privacy Policy',
    updates: 'Send me account updates on SMS and WhatsApp',
    marketing: 'Send me money tips and PaisaRoll news',
    required: 'Both are required to continue.',
    referralLabel: 'Referral code',
    optional: '(optional)',
    referralInvalid: 'Check the code. It has 4 to 16 letters and numbers.',
    submit: 'Agree and continue',
  },
  profile: {
    title: 'What should we call you?',
    nameLabel: 'Your name',
    nameInvalid: 'Use 2 to 50 letters and spaces',
    emailLabel: 'Email',
    emailInvalid: 'Enter a valid email, or leave it empty',
    submit: 'Save',
  },
} as const;
