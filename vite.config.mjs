import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  root: "examples",
  base: "./",
  plugins: [vue()],
  build: {
    outDir: "../build",
    emptyOutDir: true,
    license: { fileName: "third-party.md" },
  },
});
