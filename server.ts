import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createApp } from './server/app.ts';

async function startServer() {
  const { app, model } = createApp();
  const PORT = Number(process.env.PORT) || 3000;

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `CreditGuard server running on http://0.0.0.0:${PORT} ` +
        `(XGBoost 300-tree GBDT — held-out synthetic test set n=${model.validationSamples}: ` +
        `AUC-ROC=${model.metrics.aucRoc}, Accuracy=${model.metrics.accuracy})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start CreditGuard server:', err);
  process.exit(1);
});
