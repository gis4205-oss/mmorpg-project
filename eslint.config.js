import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/coverage/**', 'packages/server/src/generated/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // 게임 화면은 집 네트워크 주소(http, 보안 컨텍스트 아님)로도 열리므로 https 전용 API 금지
    files: ['packages/client/src/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'crypto',
          property: 'randomUUID',
          message: 'http(집 네트워크)에서는 없음. reqId.ts의 newReqId()를 쓰세요.',
        },
        {
          object: 'navigator',
          property: 'clipboard',
          message: 'http(집 네트워크)에서는 없음.',
        },
      ],
    },
  },
);
