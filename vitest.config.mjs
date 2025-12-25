import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    testTimeout: 120000, // 2 分钟超时（PDF 生成可能需要时间）
    globals: true, // 启用全局 API（describe, test, expect 等）
    environment: 'node', // Node.js 环境
    hookTimeout: 120000, // Hook 超时时间
    teardownTimeout: 10000, // 清理超时时间
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['index.js', 'bin/webpage2pdf'],
      exclude: ['node_modules/**', '__tests__/**'],
    },
  },
});

