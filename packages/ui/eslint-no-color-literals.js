// Colours come from @paisaroll/design-tokens only (WS-3 brief, M1 step 4). This rejects hex, rgb(a),
// hsl(a) and named-colour string literals in components. apps/mobile has the same rule.
const COLOR = String.raw`/^(#[0-9a-fA-F]{3,8}|(rgb|hsl)a?\(.*|white|black|red|green|blue)$/`;
const message = 'Use a colour token from the theme (@paisaroll/design-tokens), not a literal.';

module.exports = {
  files: ['**/*.{ts,tsx,js,jsx}'],
  ignores: ['**/*.config.js', 'eslint-*.js'],
  rules: {
    'no-restricted-syntax': [
      'error',
      { selector: `Literal[value=${COLOR}]`, message },
      { selector: `TemplateElement[value.raw=${COLOR}]`, message },
    ],
  },
};
