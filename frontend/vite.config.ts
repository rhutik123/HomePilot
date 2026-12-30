import { defineConfig } from "vite";
export default defineConfig({
  base: "/static/preview/",
  build: {
    outDir: "../static/preview",
    emptyOutDir: true,
    rollupOptions: {
      input: "src/main.tsx",
      output: { entryFileNames: "app.js", assetFileNames: "[name][extname]" },
    },
  },
});
