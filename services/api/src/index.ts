import { createApp } from "./app";
import { env } from "./config/env";
import { pool } from "./db/pool";

const app = createApp();
const server = app.listen(env.API_PORT, () => {
  console.log(JSON.stringify({ level: "info", service: "enterprisex-api", msg: `Listening on port ${env.API_PORT}` }));
});

async function shutdown(signal: string) {
  console.log(JSON.stringify({ level: "info", service: "enterprisex-api", msg: `Received ${signal}, draining connections...` }));
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
