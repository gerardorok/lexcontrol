import { defineConfig } from "vitest/config";
import { resolve } from "node:path";
export default defineConfig({
  test: { include: ["tests/unit/**/*.test.ts", "tests/db/**/*.test.ts"], testTimeout: 30000, fileParallelism: false },
  resolve: { alias: { "@": resolve(__dirname, "src"), "server-only": resolve(__dirname, "tests/server-only-stub.ts") } },
});
