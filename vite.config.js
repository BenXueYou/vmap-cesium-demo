import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import cesium from "vite-plugin-cesium";
import { viteStaticCopy } from "vite-plugin-static-copy";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    cesium(),
    // viteStaticCopy({
    //   targets: [
    //     {
    //       src: "node_modules/cesium/Build/*",
    //       dest: "cesium",
    //     },
    //   ],
    // }),
  ],
  optimizeDeps: {
    include: ["cesium"],
  },
  // define: {
  //   __CESIUM_BASE_URL__: JSON.stringify("/cesium/"),
  // },
  server: {
    port: 3300， // host: "0.0.0.0",
  }
});