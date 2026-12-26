import { defineConfig, type Plugin } from "vite";
// @ts-expect-error type error without @types/node package
import fs from "node:fs";
// @ts-expect-error type error without @types/node package
import path from "node:path";
// @ts-expect-error type error without @types/node package
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;

function dedupePublicWasmAssets(): Plugin {
  return {
    name: "dedupe-public-wasm-assets",
    apply: "build",
    closeBundle() {
      const distDir = path.resolve(process.cwd(), "dist");
      const assetsDir = path.join(distDir, "assets");
      if (!fs.existsSync(assetsDir)) return;
      const rules: Array<{ publicFile: string; assetPattern: RegExp }> = [
        {
          publicFile: path.join(distDir, "ort", "ort-wasm-simd-threaded.wasm"),
          assetPattern: /^ort-wasm-simd-threaded-[^/\\]+\.wasm$/i,
        },
        {
          publicFile: path.join(distDir, "mujoco", "mujoco.wasm"),
          assetPattern: /^mujoco-[^/\\]+\.wasm$/i,
        },
        {
          publicFile: path.join(distDir, "draco", "draco_decoder.wasm"),
          assetPattern: /^draco_decoder-[^/\\]+\.wasm$/i,
        },
        {
          publicFile: path.join(distDir, "draco", "draco_wasm_wrapper.js"),
          assetPattern: /^draco_wasm_wrapper-[^/\\]+\.js$/i,
        },
        {
          publicFile: path.join(distDir, "draco", "draco_decoder.js"),
          assetPattern: /^draco_decoder-[^/\\]+\.js$/i,
        },
      ];
      let savedBytes = 0;
      for (const file of fs.readdirSync(assetsDir)) {
        for (const r of rules) {
          if (r.assetPattern.test(file) && fs.existsSync(r.publicFile)) {
            const target = path.join(assetsDir, file);
            try {
              savedBytes += fs.statSync(target).size;
              fs.unlinkSync(target);
            } catch {
              // ignore unlink error
            }
          }
        }
      }
      if (savedBytes > 0) {
        console.log(
          `[BUILD] Removed duplicate WASM copies from dist/assets/ (saved ${(savedBytes / (1024 * 1024)).toFixed(2)} MB)`
        );
      }
    },
  };
}

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [dedupePublicWasmAssets()],

  // Frontend does not read import.meta.env.*; disable envDir watching so editing .env never restarts Vite
  envDir: false,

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
      // 3. Tell Vite (Chokidar v4+) via RegExp to ignore `src-tauri`, `data`, `.env`, and SQLite WAL files
      // so saving skin/character/settings NEVER triggers a full dev-server reload!
      ignored: [
        /(^|[\\/])src-tauri([\\/]|$)/,
        /(^|[\\/])data([\\/]|$)/,
        /(^|[\\/])\.env(\..+)?$/,
        /(^|[\\/])debug\.log$/,
        /\.db(-wal|-shm|-journal)?$/i,
      ],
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
              name: "master-math-curriculum",
              test: /src[\\/]frontend[\\/]features[\\/]mathCurriculum[\\/]/,
              priority: 22,
            },
            {
              name: "master-math-sandbox",
              test: /src[\\/]frontend[\\/]features[\\/]masterMathSandbox\.ts$/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
}));
