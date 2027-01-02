import { createServer } from "vite";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5217, hmr: false },
});
try {
  await server.listen();
  process.env.GAME_URL = server.resolvedUrls.local[0];
  await import("./pitch-check.mjs");
  await import("./check.mjs");
  await import("./canyon-check.mjs");
  await import("./scenarios.mjs");
  await import("./gun-range.mjs");
  await import("./placement-check.mjs");
  await import("./landing-check.mjs");
  await import("./results-check.mjs");
  await import("./rescue-check.mjs");
} finally {
  await server.close();
}
