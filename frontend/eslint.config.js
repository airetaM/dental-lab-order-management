import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
    rules: {
      // TypeScript prüft undefinierte Bezeichner; `no-undef` kennt die
      // DOM-Globals (window, Event, HTMLInputElement …) nicht.
      'no-undef': 'off',
    },
  },
  { ignores: ['dist/**', 'coverage/**'] },
)
