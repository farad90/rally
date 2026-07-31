// @ts-check
// This file didn't exist before Roadmap V2's A6 (CI pipeline) — `npm run
// lint` referenced eslint but there was no eslint.config.(js|mjs|cjs)
// anywhere in bot/, so the script had never actually run successfully
// under ESLint 9's flat-config requirement. Mirrors api/eslint.config.mjs's
// shape (recommended + typescript-eslint recommended) without pulling in
// type-aware linting or prettier, neither of which bot/ has ever depended
// on — kept minimal rather than importing api/'s stricter setup wholesale.
import js from '@eslint/js';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import globals from 'globals';

export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: { sourceType: 'module', ecmaVersion: 2022 },
      globals: { ...globals.node, ...globals.jest },
    },
    plugins: { '@typescript-eslint': tsPlugin },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'off',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': 'warn',
    },
  },
];
