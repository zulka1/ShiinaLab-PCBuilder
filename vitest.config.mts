import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ mode }) => ({
  plugins: [tsconfigPaths(), react()],
  test: {
    coverage: {
      provider: "v8",
      include: [
        "lib/skema.ts",
        "lib/otorisasi.ts",
        "lib/layanan/komponen.ts",
        "app/shop/actions.ts",
      ],
      exclude: ["lib/prisma.ts", "lib/auth.ts"],
      reporter: ["text", "html"],
      thresholds: { lines: 70, branches: 60 },
    },
    projects: [
      {
        test: {
          name: "unit",
          include: ["{lib,app,components}/**/*.test.{ts,tsx}"],
        },
      },
      {
        test: {
          name: "integrasi",
          include: ["tests/integrasi/**/*.test.ts"],
          env: loadEnv(mode, process.cwd(), ""),
          setupFiles: ["./tests/setup-integrasi.ts"],
          fileParallelism: false,
        },
      },
    ],
  },
}));
