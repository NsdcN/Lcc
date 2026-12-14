import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

/**
 * ESLint 9 flat config。
 * 注意：.vue 文件暂不纳入 ESLint（需 eslint-plugin-vue + vue-eslint-parser），
 * W1 阶段先由 Prettier 保证格式，P3 阶段接入 Vue 规则。
 */
export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.nuxt/**',
      '**/.output/**',
      '**/coverage/**',
      '**/*.vue',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,mts,cts,js,mjs}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      'no-console': 'error',
      eqeqeq: ['error', 'always'],
    },
  },
  {
    // 脚本与工具允许直接打印（验收脚本需要输出结果）
    files: ['scripts/**/*.{ts,mjs}', '**/*.config.{ts,mjs}', 'eslint.config.mjs'],
    rules: { 'no-console': 'off' },
  },
);
