import { fileURLToPath } from "node:url";
import { defaultClientConditions, defineConfig } from "vite";

export default defineConfig({
  resolve: {
    alias: {
      "@avatarz": fileURLToPath(
        new URL("./.deps/avatarz/src", import.meta.url),
      ),
    },
    conditions: ["onnxruntime-web-use-extern-wasm", ...defaultClientConditions],
  },
});
