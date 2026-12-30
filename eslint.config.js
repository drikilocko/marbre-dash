import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist', 'node_modules', 'src-tauri/target', 'src-tauri/gen', 'coverage', 'supabase'],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      // Règle d'architecture : les features ne parlent jamais directement aux adaptateurs.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['dexie', '@/data/local/*', '@/data/supabase/*'],
              message: 'Passez par les repositories : useDataSource() ou les hooks de @/data.',
            },
          ],
        },
      ],
    },
  },
  {
    // Les adaptateurs, le seed et l'auth ont le droit d'importer Dexie / Supabase.
    files: ['src/data/**', 'src/auth/**', 'scripts/**', 'src/**/*.test.{ts,tsx}', 'src/test/**'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    // Une feature ne doit pas importer une autre feature (seulement le cœur partagé).
    files: ['src/features/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['dexie', '@/data/local/*', '@/data/supabase/*'],
              message: 'Passez par les repositories : useDataSource() ou les hooks de @/data.',
            },
            {
              group: ['@/features/*'],
              message:
                "N'importez pas une autre feature : demandez à la fondation d'exposer le code dans le cœur partagé.",
            },
          ],
        },
      ],
    },
  },
  prettier,
);
