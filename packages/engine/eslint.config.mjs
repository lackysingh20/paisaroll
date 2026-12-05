// Mirrors the root eslint.config.mjs rules. The root config can't resolve its imports until the
// root package.json gains the eslint devDependencies (WS-1 status file, Requests). Once it does,
// replace this file with: export { default } from '../../eslint.config.mjs';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['coverage/**', 'node_modules/**', 'test/parity/site/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
);
