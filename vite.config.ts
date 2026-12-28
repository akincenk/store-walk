import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vitest/config";
import { injectPrecache } from "./build/precache";

function precache(): Plugin {
  let outDir = "dist";
  return {
    name: "store-walk-precache",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      injectPrecache(outDir);
    },
  };
}

export default defineConfig({
  plugins: [react(), precache()],
  server: { host: true },
  preview: { host: true },
  test: { environment: "jsdom", include: ["tests/**/*.test.{ts,tsx}"], setupFiles: ["tests/setup.ts"] },
});
