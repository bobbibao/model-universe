import { baseConfig, frontEndFolders } from '@mu/eslint-config';
import { defineConfig } from 'eslint/config';

export default defineConfig(
  { ignores: ['.next/**', 'next-env.d.ts'] },
  ...baseConfig(import.meta.dirname),
  frontEndFolders,
  {
    files: [
      'src/app/**/{layout,page,loading,error,global-error,not-found,global-not-found,sitemap,robots,manifest}.{ts,tsx}',
      'src/i18n/request.ts',
      'next.config.ts',
      'postcss.config.mjs',
      'vitest.config.ts',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'TSEnumDeclaration', message: 'Use an `as const` object and a derived union type.' },
        {
          selector: 'TSAsExpression > TSAsExpression[typeAnnotation.type="TSUnknownKeyword"]',
          message: 'Parse or narrow the value instead of `as unknown as`.',
        },
      ],
    },
  },
  {
    files: ['tests/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
    },
  },
);
