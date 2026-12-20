import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '**/.next/**',
      '**/next-env.d.ts',
      'out/**',
      '.tmp/**',
      'tools/phpcs/vendor/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', ignoreRestSiblings: true }],
    },
  },
  // The runtime ships to browsers on customers' sites: browser globals only.
  { files: ['packages/runtime/**'], languageOptions: { globals: { ...globals.browser } } },
  // Client components of the platform run in the browser.
  { files: ['apps/platform/app/components/**'], languageOptions: { globals: { ...globals.browser } } },
  // Browser QA scripts run code inside the page through Playwright's page.evaluate().
  { files: ['scripts/qa-*.mjs'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
  // Tests edit sample JSON in place to produce invalid inputs; typing every mutation adds nothing.
  { files: ['**/test/**'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
  prettier,
);
