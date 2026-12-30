import js from '@eslint/js';
import { importX } from 'eslint-plugin-import-x';
import jest from 'eslint-plugin-jest';
import n from 'eslint-plugin-n';
import promise from 'eslint-plugin-promise';
import unusedImports from 'eslint-plugin-unused-imports';
import globals from 'globals';

// Files that only run in development, so may import devDependencies
const DEV_FILES = ['test/**/*.js', 'e2e/**/*.js', '*.config.js'];

export default [
  {
    // Generated: the coverage report and built files
    ignores: ['coverage/**', 'dist/**'],
  },
  js.configs.recommended,
  importX.flatConfigs.recommended,
  n.configs['flat/recommended-module'],
  promise.configs['flat/recommended'],
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
    plugins: {
      'unused-imports': unusedImports,
    },
    rules: {
      camelcase: 0,
      curly: 2,
      eqeqeq: 2,
      'guard-for-in': 2,
      'max-depth': ['error', { max: 4 }],
      'no-irregular-whitespace': 2,
      'no-undef': 2,
      'unused-imports/no-unused-imports': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-var': 1,
      'import-x/no-cycle': 'error',
      'n/no-path-concat': 'error',
      'n/prefer-node-protocol': 'error',
    },
  },
  {
    files: DEV_FILES,
    rules: {
      'n/no-unpublished-import': 'off',
    },
  },
  {
    files: ['test/**/*.js'],
    ...jest.configs['flat/recommended'],
  },
  {
    // Playwright tests: callbacks passed to page.evaluate() run in the browser
    files: ['e2e/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
  },
];
