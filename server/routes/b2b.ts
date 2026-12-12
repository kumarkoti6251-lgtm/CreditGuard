import { Router, type NextFunction, type Request, type Response } from 'express';
import { getTrainedModel } from '../ai/trainModel.ts';
import { API_VERSION, VALIDATION_LIMITS } from '../config.ts';
import {
  createApiKeyAuthMiddleware,
  defaultRateLimiter,
  sendApiError,
  type InMemoryRateLimiter,
} from '../saas/middleware.ts';
import {
  computeB2bFairnessReport,
  computeKfsSchedule,
  evaluateB2bEarlyWarning,
  runB2bSimulation,
  scoreB2bPredict,
  validateEarlyWarningPayload,
  validateKfsPayload,
  validatePredictPayload,
} from '../saas/services.ts';
import {
  consumeMonthlyQuotaAtomic,
  getTenantAuditLog,
  getTenantUsageSummary,
  recordAuditDecision,
} from '../saas/tenantStore.ts';

export function createB2bRouter(rateLimiter: InMemoryRateLimiter = defaultRateLimiter): Router {
  const router = Router();
  const requireApiKey = createApiKeyAuthMiddleware(rateLimiter);

  // GET /health -> open (no X-API-Key required)
  router.get('/health', (_req: Request, res: Response) => {
    let modelLoaded = false;
    try {
      const model = getTrainedModel();
      modelLoaded = Boolean(model && Array.isArray(model.trees) && model.trees.length > 0);
    } catch {
      modelLoaded = false;
    }
    res.json({
      status: modelLoaded ? 'ok' : 'degraded',
      model_loaded: modelLoaded,
      version: API_VERSION,
    });
  });

  // POST /predict -> exact TreeSHAP + bands + metering + audit_log
  router.post('/predict', requireApiKey, (req: Request, res: Response) => {
    const validated = validatePredictPayload(req.body);
    if (!validated.ok) {
      sendApiError(res, 422, 'validation_error', validated.detail);
      return;
    }

    const tenant = req.tenant!;
    const requestId = req.requestId ?? '';

    try {
      // Score before incrementing quota so any unexpected 5xx never bills the tenant
      const scored = scoreB2bPredict(validated.data);

      const quota = consumeMonthlyQuotaAtomic(tenant);
      if (!quota.allowed) {
        sendApiError(
          res,
          429,
          'quota_exceeded',
          `Monthly plan limit of ${quota.limit} assessments reached for ${tenant.name}.`
        );
        return;
      }

      recordAuditDecision({
        tenantId: tenant.id,
        requestId,
        endpoint: '/predict',
        borrowerName: validated.data.borrower_name,
        loanAmount: validated.data.loan_amount,
        tenure: validated.data.tenure,
        risk: scored.risk,
        band: scored.band,
        decision: scored.decision,
      });

      res.json({
        ...scored,
        request_id: requestId,
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Unexpected scoring error.';
      sendApiError(res, 500, 'internal_error', detail);
    }
  });

  // POST /simulate -> model-driven grid-search what-if + LRU(256) + metering + audit_log
  router.post('/simulate', requireApiKey, (req: Request, res: Response) => {
    const validated = validatePredictPayload(req.body);
    if (!validated.ok) {
      sendApiError(res, 422, 'validation_error', validated.detail);
      return;
    }

    let baselineValidated;
    if (req.body && typeof req.body === 'object' && 'baseline' in req.body && req.body.baseline != null) {
      const bRes = validatePredictPayload(req.body.baseline);
      if (!bRes.ok) {
        sendApiError(res, 422, 'validation_error', `baseline: ${bRes.detail}`);
        return;
      }
      baselineValidated = bRes.data;
    }

    const tenant = req.tenant!;
    const requestId = req.requestId ?? '';

    try {
      const { result } = runB2bSimulation(validated.data, baselineValidated);

      // Cache hits still count toward monthly metering atomically
      const quota = consumeMonthlyQuotaAtomic(tenant);
      if (!quota.allowed) {
        sendApiError(
          res,
          429,
          'quota_exceeded',
          `Monthly plan limit of ${quota.limit} assessments reached for ${tenant.name}.`
        );
        return;
      }

      recordAuditDecision({
        tenantId: tenant.id,
        requestId,
        endpoint: '/simulate',
        borrowerName: validated.data.borrower_name,
        loanAmount: validated.data.loan_amount,
        tenure: validated.data.tenure,
        risk: result.risk,
        band: result.band,
        decision: result.decision,
      });

      res.json({
        ...result,
        request_id: requestId,
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Unexpected simulation error.';
      sendApiError(res, 500, 'internal_error', detail);
    }
  });

  // POST /early-warning -> 12-week cash-flow drop check with en/kn/hi rescheduling templates
  router.post('/early-warning', requireApiKey, (req: Request, res: Response) => {
    const validated = validateEarlyWarningPayload(req.body);
    if (!validated.ok) {
      sendApiError(res, 422, 'validation_error', validated.detail);
      return;
    }

    const result = evaluateB2bEarlyWarning(validated.data);
    res.json({
      ...result,
      request_id: req.requestId ?? '',
    });
  });

  // GET /fairness -> held-out synthetic fairness audit + counterfactual test.
  // Passes through browser HTML page loads (Accept: text/html with no X-API-Key) so the
  // existing React Router SPA page at /fairness continues to load normally on refresh.
  router.get(
    '/fairness',
    (req: Request, res: Response, next: NextFunction) => {
      const accept = req.header('accept') ?? '';
      const hasApiKey = Boolean(req.header('x-api-key'));
      if (!hasApiKey && accept.includes('text/html')) {
        next();
        return;
      }
      requireApiKey(req, res, () => {
        try {
          const report = computeB2bFairnessReport();
          res.json({
            ...report,
            request_id: req.requestId ?? '',
          });
        } catch (err) {
          const detail = err instanceof Error ? err.message : 'Unable to compute fairness report.';
          sendApiError(res, 500, 'internal_error', detail);
        }
      });
    }
  );

  // POST /kfs -> RBI-style Key Fact Statement with reducing-balance amortization schedule
  router.post('/kfs', requireApiKey, (req: Request, res: Response) => {
    const validated = validateKfsPayload(req.body);
    if (!validated.ok) {
      sendApiError(res, 422, 'validation_error', validated.detail);
      return;
    }

    const schedule = computeKfsSchedule(validated.data);
    res.json({
      ...schedule,
      request_id: req.requestId ?? '',
    });
  });

  // GET /saas-usage -> current tenant monthly quota usage
  router.get('/saas-usage', requireApiKey, (req: Request, res: Response) => {
    const summary = getTenantUsageSummary(req.tenant!);
    res.json(summary);
  });

  // GET /audit-log?limit=50 (default 50, max 200) -> tenant-isolated decisions only
  router.get('/audit-log', requireApiKey, (req: Request, res: Response) => {
    let limit: number = VALIDATION_LIMITS.audit_log_limit.default;
    if (req.query.limit !== undefined) {
      const parsed = Number(req.query.limit);
      if (!Number.isInteger(parsed) || parsed < VALIDATION_LIMITS.audit_log_limit.min) {
        sendApiError(
          res,
          422,
          'validation_error',
          `limit must be an integer between ${VALIDATION_LIMITS.audit_log_limit.min} and ${VALIDATION_LIMITS.audit_log_limit.max}.`
        );
        return;
      }
      limit = Math.min(VALIDATION_LIMITS.audit_log_limit.max, parsed);
    }

    const entries = getTenantAuditLog(req.tenant!.id, limit);
    res.json({
      tenant: req.tenant!.name,
      limit,
      count: entries.length,
      entries,
    });
  });

  return router;
}
