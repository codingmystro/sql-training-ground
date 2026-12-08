import { loadConfig } from "./config.js";
import { buildServer } from "./server.js";

async function main() {
  const config = loadConfig();
  const { app, close } = await buildServer(config);

  const shutdown = async (signal: string) => {
    app.log.info(`Received ${signal}, shutting down...`);
    await close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ port: config.port, host: config.host });
  app.log.info(
    `SQL Training Ground API listening at http://${config.host}:${config.port} (machine=${config.machineId}, dataDir=${config.dataDir})`
  );
}

main().catch((err) => {
  console.error("Failed to start API server:", err);
  process.exit(1);
});
