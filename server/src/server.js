import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { startEscalationScheduler } from './services/escalationService.js';
import { validateGeminiConfig } from './services/aiService.js';

async function bootstrap() {
  await connectDB();
  validateGeminiConfig();

  const scheduler = startEscalationScheduler({
    intervalMs: env.escalationCheckIntervalMs,
    runOnStart: true,
  });

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[MINDORA] Server running at http://localhost:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async () => {
    scheduler.stop();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();
