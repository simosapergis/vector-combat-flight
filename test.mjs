import { createServer } from "vite";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5217, hmr: false },
});
try {
  await server.listen();
  process.env.GAME_URL = server.resolvedUrls.local[0];
  await import("./check.mjs");
  await import("./scenarios.mjs");
  await import("./rescue-check.mjs");
} finally {
  await server.close();
}
