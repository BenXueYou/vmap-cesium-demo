import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import cesium from "vite-plugin-cesium";
// import { viteStaticCopy } from "vite-plugin-static-copy";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    cesium(),
  ],
  optimizeDeps: {
    include: ["cesium"],
  },
  server: {
    host: true,
    port: 3300 // host: "0.0.0.0",
  }
});