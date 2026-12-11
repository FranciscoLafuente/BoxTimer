import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import noUnsanitized from 'eslint-plugin-no-unsanitized';
import security from 'eslint-plugin-security';
import tseslint from 'typescript-eslint';

/**
 * Reglas de arquitectura por capas (Clean Architecture):
 *   domain  <-  application  <-  infrastructure / ui   (las flechas apuntan hacia el dominio)
 * Una capa interior NUNCA importa de una exterior.
 */
const layerRule = (forbidden, layer) => ({
  'no-restricted-imports': [
    'error',
    {
      patterns: forbidden.map((name) => ({
        group: [`**/${name}`, `**/${name}/**`],
        message: `La capa "${layer}" no puede depender de "${name}" (regla de dependencia).`,
      })),
    },
  ],
});

export default defineConfig(
  {
    ignores: [
      'dist/**',
      'coverage/**',
      'dev-dist/**',
      'node_modules/**',
      'test-results/**',
      'playwright-report/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  security.configs.recommended,
  noUnsanitized.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: {
        project: ['./tsconfig.json', './tsconfig.node.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Clean Code: funciones pequeñas, simples y con pocos parámetros.
      complexity: ['error', 10],
      'max-params': ['error', 4],
      'max-depth': ['error', 3],
      'max-lines-per-function': ['error', { max: 70, skipBlankLines: true, skipComments: true }],
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      eqeqeq: ['error', 'always'],
      curly: ['error', 'all'],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-param-reassign': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      // Seguridad (OWASP ASVS V1 codificación, V3 frontend web, V15 codificación segura).
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',
      'no-restricted-properties': [
        'error',
        { object: 'document', property: 'write', message: 'Prohibido document.write.' },
        { object: 'document', property: 'writeln', message: 'Prohibido document.writeln.' },
      ],
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true, allowBoolean: false, allowNullish: false },
      ],
      // Falso positivo habitual con objetos tipados; se revisa en revisión de código.
      'security/detect-object-injection': 'off',
    },
  },
  {
    files: ['src/domain/**/*.ts'],
    rules: layerRule(['application', 'infrastructure', 'ui', 'i18n'], 'domain'),
  },
  { files: ['src/application/**/*.ts'], rules: layerRule(['infrastructure', 'ui'], 'application') },
  {
    files: ['src/i18n/**/*.ts'],
    rules: layerRule(['domain', 'application', 'infrastructure', 'ui'], 'i18n'),
  },
  { files: ['src/infrastructure/**/*.ts'], rules: layerRule(['ui'], 'infrastructure') },
  {
    files: ['tests/**/*.ts'],
    rules: {
      'max-lines-per-function': 'off',
      'max-lines': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  { files: ['eslint.config.js'], extends: [tseslint.configs.disableTypeChecked] },
  {
    files: ['*.config.js', '*.config.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
);
