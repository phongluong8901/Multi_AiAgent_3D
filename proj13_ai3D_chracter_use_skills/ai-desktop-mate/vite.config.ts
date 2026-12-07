import { defineConfig } from "vite";
// @ts-expect-error type error without @types/node package
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  optimizeDeps: {
    exclude: ["@mujoco/mujoco", "onnxruntime-web"],
  },
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
        protocol: "ws",
        host,
        port: 1421,
      }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri` and `data`
      ignored: ["**/src-tauri/**", "**/data/**"],
    },
  },
  build: {
    chunkSizeWarningLimit: 750,
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            {
              name: "vite-preload",
              test: /vite[\\/]preload-helper|__vite-browser-external/,
              priority: 45,
            },
            {
              name: "vendor-rl",
              test: /node_modules[\\/](@mujoco[\\/]mujoco|onnxruntime-web)/,
              priority: 42,
            },
            {
              name: "vendor-vrm",
              test: /node_modules[\\/]@pixiv[\\/]three-vrm/,
              priority: 40,
            },
            {
              name: "vendor-maplibre",
              test: /node_modules[\\/](maplibre-gl|react-map-gl|@maplibre)/,
              priority: 38,
            },
            {
              name: "vendor-deckgl",
              test: /node_modules[\\/](@deck\.gl|@luma\.gl|@loaders\.gl|@math\.gl)/,
              priority: 36,
            },
            {
              name: "vendor-three-addons",
              test: /node_modules[\\/]three[\\/]examples[\\/]/,
              priority: 35,
            },
            {
              name: "vendor-three",
              test: /node_modules[\\/]three[\\/]/,
              priority: 30,
            },
            {
              name: "vendor-tauri",
              test: /node_modules[\\/]@tauri-apps[\\/]/,
              priority: 25,
            },
            {
              name: "live-web-engine",
              test: /src[\\/]backend[\\/](liveWebBuilder|liveWebQualityGate|duckUiKit)\.ts$/,
              priority: 22,
            },
            {
              name: "backend-assistant",
              test: /src[\\/]backend[\\/](assistant|heuristicCommandRouter|toolForge|englishCoachRunner)\.ts$/,
              priority: 20,
            },
            {
              name: "core-3d-fx",
              test: /src[\\/]core[\\/](p2pArena|props3d|microduckRlArena3d|waterPool|webEggs3d)\.ts$/,
              priority: 18,
            },
            {
              name: "ui-features",
              test: /src[\\/]frontend[\\/]features[\\/](workspaceChatUi|liveWebEggUi|siriVoiceUi)\.ts$/,
              priority: 16,
            },
            {
              name: "ui-html",
              test: /src[\\/]frontend[\\/]components[\\/](?!(mountUi|animationManagerModal|dataChartEngine)\.ts$)/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
}));
