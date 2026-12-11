import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { getDbStatus } from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import checkinRoutes from './routes/checkinRoutes.js';
import actionPlanRoutes from './routes/actionPlanRoutes.js';
import caseRoutes from './routes/caseRoutes.js';
import appointmentRoutes from './routes/appointmentRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { notFoundHandler, errorHandler } from './middleware/errorMiddleware.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.clientUrl,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const db = getDbStatus();
    res.status(200).json({
      service: 'MINDORA API',
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: {
        configured: db.configured,
        connected: db.connected,
      },
      ai: {
        provider: 'google-genai',
        configured: Boolean(env.geminiApiKey),
        model: env.geminiModel,
      },
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/checkins', checkinRoutes);
  app.use('/api/action-plans', actionPlanRoutes);
  app.use('/api/cases', caseRoutes);
  app.use('/api/appointments', appointmentRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
