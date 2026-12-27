/** Node 集成测试与 Vue DOM 测试分别声明环境，不复用业务仓库测试配置。 */
import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
export default defineConfig({
  plugins: [vue()],
  esbuild: { tsconfigRaw: { compilerOptions: { experimentalDecorators: true } } },
  // 固定 Vitest 3 工具链的分环境配置；升级 Vitest 时应迁移到 test.projects。
  test: { include: ['api/**/*.test.ts', 'web/**/*.test.ts'], environment: 'node', environmentMatchGlobs: [['web/**/*.test.ts', './tools/dom-environment.ts']], fileParallelism: false },
});
