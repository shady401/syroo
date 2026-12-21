import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

const port = Number(process.env.PORT ?? 3000);
const basePath = process.env.BASE_PATH ?? "/";

// Mirrors Vercel serverless functions locally in dev preview.
function makeApiDevMiddleware(route: string, modulePath: string): Plugin {
  return {
    name: `api-dev-middleware-${route.replace(/\//g, "-")}`,
    configureServer(server) {
      server.middlewares.use(route, async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: "Method not allowed" }));
          return;
        }
        try {
          const { default: handler } = await server.ssrLoadModule(modulePath);
          let raw = "";
          req.on("data", (chunk) => (raw += chunk));
          req.on("end", async () => {
            let body: unknown = {};
            try { body = raw ? JSON.parse(raw) : {}; } catch { /* ignore */ }
            const fakeReq = { method: req.method, headers: req.headers, body };
            const fakeRes = {
              status(code: number) { res.statusCode = code; return this; },
              json(payload: unknown) {
                res.setHeader("Content-Type", "application/json");
                res.end(JSON.stringify(payload));
              },
            };
            await handler(fakeReq, fakeRes);
          });
        } catch (err) {
          console.error(`[api-dev-middleware ${route}]`, err);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: "Internal error" }));
        }
      });
    },
  };
}

// GET variant — for endpoints like /api/pinterest-preview?url=...
function makeApiGetMiddleware(route: string, modulePath: string): Plugin {
  return {
    name: `api-get-middleware-${route.replace(/\//g, "-")}`,
    configureServer(server) {
      server.middlewares.use(route, async (req, res) => {
        try {
          const { default: handler } = await server.ssrLoadModule(modulePath);
          const fakeReq = { method: req.method, headers: req.headers, url: req.url, query: Object.fromEntries(new URL(req.url ?? "", "http://localhost").searchParams) };
          const fakeRes = {
            status(code: number) { res.statusCode = code; return this; },
            setHeader(k: string, v: string) { res.setHeader(k, v); return this; },
            end(body?: string) { res.end(body); },
            json(payload: unknown) {
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify(payload));
            },
          };
          await handler(fakeReq, fakeRes);
        } catch (err) {
          console.error(`[api-get-middleware ${route}]`, err);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: "Internal error" }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  for (const [k, v] of Object.entries(env)) {
    if (process.env[k] === undefined) {
      process.env[k] = v;
    }
  }

  return {
    base: basePath,
    plugins: [
      react(),
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: [
          "syroo-logo.svg",
          "syroo-logo-full.svg",
          "apple-touch-icon.png",
          "pwa-192x192.png",
          "pwa-512x512.png",
          "pwa-maskable-512x512.png",
        ],
        manifest: {
          id: "/",
          name: "Syroo",
          short_name: "Syroo",
          description: "Syroo — Global, Direct & Group Realtime Chat",
          theme_color: "#000000",
          background_color: "#000000",
          display: "standalone",
          orientation: "portrait",
          start_url: "/",
          scope: "/",
          icons: [
            {
              src: "/pwa-192x192.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "/pwa-512x512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "/pwa-maskable-512x512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable",
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          globPatterns: ["**/*.{js,css,html,ico,png,svg,woff,woff2}"],
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: "CacheFirst",
              options: {
                cacheName: "google-fonts-cache",
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: "CacheFirst",
              options: {
                cacheName: "gstatic-fonts-cache",
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: "module",
        },
      }),
      makeApiDevMiddleware("/api/ai-reply", path.resolve(import.meta.dirname, "api/ai-reply.ts")),
      makeApiDevMiddleware("/api/ai-image", path.resolve(import.meta.dirname, "api/ai-image.ts")),
      makeApiDevMiddleware("/api/discord-backup", path.resolve(import.meta.dirname, "api/discord-backup.ts")),
      makeApiDevMiddleware("/api/signup", path.resolve(import.meta.dirname, "api/signup.ts")),
      makeApiDevMiddleware("/api/games-move", path.resolve(import.meta.dirname, "api/games-move.ts")),
      makeApiGetMiddleware("/api/pinterest-preview", path.resolve(import.meta.dirname, "api/pinterest-preview.ts")),
      makeApiGetMiddleware("/api/ping", path.resolve(import.meta.dirname, "api/ping.ts")),
      makeApiGetMiddleware("/api/giphy", path.resolve(import.meta.dirname, "api/giphy.ts")),
      makeApiGetMiddleware("/api/instagram-reels", path.resolve(import.meta.dirname, "api/instagram-reels.ts")),
    ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    fs: {
      strict: true,
    },
  },
    preview: {
      port,
      host: "0.0.0.0",
      allowedHosts: true,
    },
  };
});
