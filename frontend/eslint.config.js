import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import jsxA11y from '@htmlacademy/eslint-plugin-jsx-a11y'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', '**/._*', '**/.DS_Store', '**/coverage/**', 'test-results/**']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      jsxA11y.flatConfigs.recommended,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // Los controles del kit (`Input`, `Select`) envuelven el DOM
      // nativo: la regla debe reconocerlos como control del `<label>`.
      'jsx-a11y/label-has-associated-control': [
        'error',
        { controlComponents: ['Input', 'Select'] },
      ],
    },
  },
  {
    // El `fetch` directo solo está permitido en el cliente
    // centralizado; vistas, componentes, stores y hooks pasan por `src/api/`.
    files: ['src/**/*.{js,jsx}'],
    ignores: ['src/api/client.js'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'fetch',
          message:
            'Fetch directo prohibido: usa src/api/client.js o un módulo src/api/*Api.js.',
        },
      ],
    },
  },
  {
    // Configuración, tests unitarios y E2E se ejecutan en Node:
    // `process`, `__dirname`, etc. (además de los globals del navegador
    // que jsdom inyecta en los tests).
    files: ['**/*.config.js', 'e2e/**', 'test/**'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
  },
])
