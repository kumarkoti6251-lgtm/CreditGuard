import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { getTrainedModel, type TrainedGBDTModel } from './ai/trainModel.ts';
import { initDatabase } from './db.ts';
import { initEcosystemDatabase } from './ecosystem/ingestion.ts';
import { alertsRouter } from './routes/alerts.ts';
import { authRouter } from './routes/auth.ts';
import { createB2bRouter } from './routes/b2b.ts';
import { chatRouter } from './routes/chat.ts';
import { ecosystemRouter } from './routes/ecosystem.ts';
import { fairnessRouter } from './routes/fairness.ts';
import { finteachRouter } from './routes/finteach.ts';
import { underwritingRouter } from './routes/underwriting.ts';
import {
  corsMiddleware,
  defaultRateLimiter,
  requestContextMiddleware,
  sendApiError,
  type InMemoryRateLimiter,
} from './saas/middleware.ts';
import { initSaasTables } from './saas/tenantStore.ts';

export interface CreateAppOptions {
  rateLimiter?: InMemoryRateLimiter;
}

export function createApp(options: CreateAppOptions = {}): {
  app: Express;
  model: TrainedGBDTModel;
} {
  // Load model once at startup & initialize SQLite tables (app, ecosystem, multi-tenant SaaS)
  const model = getTrainedModel();
  initDatabase();
  initEcosystemDatabase();
  initSaasTables();

  const app = express();
  app.set('trust proxy', 1);

  // Request-ID + structured PII-safe JSON logs + restricted CORS
  app.use(requestContextMiddleware);
  app.use(corsMiddleware);
  app.use(express.json({ limit: '10mb' }));

  // Malformed JSON / payload size error handler -> consistent {error, detail}
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      sendApiError(res, 400, 'invalid_json', 'Malformed JSON in request body.');
      return;
    }
    if (err && typeof err === 'object' && 'status' in err && (err as { status?: number }).status === 413) {
      sendApiError(res, 413, 'payload_too_large', 'Audio clip is too large. Please keep voice messages under 45 seconds.');
      return;
    }
    next(err);
  });

  // Multi-tenant B2B SaaS API routes (/health, /predict, /simulate, /early-warning, /fairness, /kfs, /saas-usage, /audit-log)
  app.use('/', createB2bRouter(options.rateLimiter ?? defaultRateLimiter));

  // Existing React frontend API routes (preserved verbatim)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'CreditGuard API',
      dataset_type: 'synthetic',
      model_auc_roc: model.metrics.aucRoc,
      model_accuracy: model.metrics.accuracy,
      trees: model.trees.length,
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/underwriting', underwritingRouter);
  app.use('/api/finteach', finteachRouter);
  app.use('/api/alerts', alertsRouter);
  app.use('/api/fairness', fairnessRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/ecosystem', ecosystemRouter);

  // Unknown /api route handler
  app.use('/api', (_req, res) => {
    sendApiError(res, 404, 'not_found', 'API endpoint not found.');
  });

  return { app, model };
}
