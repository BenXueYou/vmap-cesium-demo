import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import cesium from "vite-plugin-cesium";
import { cityCompareDelay } from "./tools/city-compare/viteDelay.js";
// import { viteStaticCopy } from "vite-plugin-static-copy";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    cesium(),
    cityCompareDelay,
  ],
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        cityCompare: fileURLToPath(new URL("./city-compare.html", import.meta.url)),
      },
    },
  },
  optimizeDeps: {
    include: ["cesium"],
  },
  server: {
    host: true,
    port: 3300 // host: "0.0.0.0",
  }
});