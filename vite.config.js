import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import cesium from "vite-plugin-cesium";
import { cityCompareDelay } from "./tools/city-compare/viteDelay.js";
// import { viteStaticCopy } from "vite-plugin-static-copy";

function delayCityLodFixture(server) {
  server.middlewares.use((request, response, next) => {
    const url = new URL(request.url, "http://localhost");
    if (url.pathname !== "/city-lod/detail.gltf" || url.searchParams.get("delay") !== "3000") {
      next();
      return;
    }

    const timer = setTimeout(next, 3000);
    response.once("close", () => clearTimeout(timer));
  });
}

export default defineConfig({
  plugins: [
    vue(),
    cesium(),
    cityCompareDelay,
    {
      name: "city-lod-fixture",
      configureServer: delayCityLodFixture,
      configurePreviewServer: delayCityLodFixture,
    },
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
