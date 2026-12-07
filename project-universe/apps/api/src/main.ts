import { ConfigError, loadConfig, redactConfig } from "@universe/config";
import { createStorage } from "@universe/database";
import { API_PREFIX, WS_PATH } from "@universe/shared";
import { buildApp } from "./app.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const storage = await createStorage({
    driver: config.STORAGE_DRIVER,
    databaseUrl: config.DATABASE_URL,
    dataDir: config.DATA_DIR,
  });
  const { app, ctx } = await buildApp({ config, storage });
  app.log.info({ config: redactConfig(config) }, "Configuration loaded");

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, "Shutting down – saving world");
    try {
      await app.close();
      process.exit(0);
    } catch (error) {
      app.log.error({ err: error }, "Shutdown failed");
      process.exit(1);
    }
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ host: config.HOST, port: config.PORT });
  if (config.SIMULATION_AUTOSTART) ctx.world.start();
  app.log.info(`PROJECT UNIVERSE API: http://${config.HOST}:${config.PORT}${API_PREFIX} · WebSocket: ws://${config.HOST}:${config.PORT}${WS_PATH}`);
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError) {
    console.error(error.message);
  } else {
    console.error(error);
  }
  process.exit(1);
});
