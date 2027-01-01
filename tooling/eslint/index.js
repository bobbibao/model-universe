import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const restrictedSyntax = [
  { selector: 'TSEnumDeclaration', message: 'Use an `as const` object and a derived union type.' },
  { selector: 'ExportDefaultDeclaration', message: 'Use named exports.' },
  {
    selector: 'TSAsExpression > TSAsExpression[typeAnnotation.type="TSUnknownKeyword"]',
    message: 'Parse or narrow the value instead of `as unknown as`.',
  },
];

/** Rules of AGENTS.md for every TypeScript package. Usage: `export default baseConfig(import.meta.dirname)`. */
export const baseConfig = (tsconfigRootDir) =>
  defineConfig(
    { ignores: ['dist/**', 'storybook-static/**', 'coverage/**'] },
    js.configs.recommended,
    {
      files: ['**/*.{ts,tsx}'],
      extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
      languageOptions: { parserOptions: { projectService: true, tsconfigRootDir } },
      rules: {
        '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
        '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
        '@typescript-eslint/naming-convention': [
          'error',
          { selector: 'interface', format: ['PascalCase'], prefix: ['I'] },
          { selector: ['class', 'typeAlias', 'typeParameter'], format: ['PascalCase'] },
          {
            selector: 'variable',
            types: ['boolean'],
            format: ['PascalCase'],
            prefix: ['is', 'has', 'can', 'should'],
          },
        ],
        // Nest modules are classes whose whole content is their decorator.
        '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
        '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
        'no-console': 'error',
        'no-restricted-syntax': ['error', ...restrictedSyntax],
      },
    },
    {
      files: ['**/*.{test,stories}.{ts,tsx}', 'test/**/*.ts', '**/*.config.{ts,js}', '.storybook/**'],
      rules: {
        '@typescript-eslint/no-non-null-assertion': 'off',
        // Vitest matchers such as expect.any() are typed `any`.
        '@typescript-eslint/no-unsafe-assignment': 'off',
        'no-restricted-syntax': ['error', ...restrictedSyntax.slice(0, 1)],
      },
    },
  );

/** apps/admin and apps/storefront: every file has a folder, and styles have one of their own. */
export const frontEndFolders = [
  {
    files: ['src/features/*/*.{ts,tsx}', 'src/{components,lib}/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'Program', message: 'Every file has a folder: see "Inside a front end" in AGENTS.md.' },
      ],
    },
  },
  {
    files: ['src/{app,components,features}/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              // The files of this app; a package keeps its styles where it wants.
              regex: String.raw`^(?!.*/styles/)(?:\.|@/).*\.css$`,
              message: 'Styles lie in a styles folder: see "Inside a front end" in AGENTS.md.',
            },
          ],
        },
      ],
    },
  },
];
