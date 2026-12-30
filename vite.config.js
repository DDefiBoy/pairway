import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: { target: "es2022" },
  // The bindings find their WebAssembly file by relative path, which pre-bundling breaks.
  optimizeDeps: { exclude: ["@anomaorg/arm-bindings"] },
});
