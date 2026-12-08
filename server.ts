import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  getTrainedSystem,
  predictCardiovascularRisk,
  predictDiabetesRisk,
} from './src/ml/trainer';
import {
  extractTokenFromRequest,
  hashPassword,
  requireAdmin,
  requireAuth,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type AuthenticatedRequest,
} from './src/server/auth';
import {
  deletePredictionById,
  findUserByEmail,
  findUserById,
  getPredictionById,
  getSystemAggregateStats,
  listUserPredictions,
  logAuditEvent,
  registerUser,
  saveUserPrediction,
} from './src/server/db';
import {
  validateAssessmentRequest,
  validateRegistration,
} from './src/server/validation';

async function bootstrapServer() {
  const mlSystem = getTrainedSystem();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const defaultAllowedOrigins = [
    'https://healthpredict-ai-five.vercel.app',
    'http://localhost:3000',
    'http://localhost:5173',
  ];
  const envAllowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const allowedOrigins = Array.from(new Set([...defaultAllowedOrigins, ...envAllowedOrigins]));

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    // Verify Origin matches Host/allowedOrigins on cookie-authenticated mutations
    if (
      origin &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
      !req.headers.authorization?.startsWith('Bearer ') &&
      req.headers.cookie?.includes(SESSION_COOKIE_NAME)
    ) {
      const expectedHost = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
      let originHost = '';
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = '';
      }
      if (!allowedOrigins.includes(origin) && originHost !== expectedHost) {
        res.status(403).json({ error: 'Cross-origin request rejected.' });
        return;
      }
    }
    next();
  });

  const setSessionCookie = (req: express.Request, res: express.Response, token: string) => {
    const isHttps =
      req.secure ||
      req.headers['x-forwarded-proto'] === 'https';
    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
      maxAge: 1000 * 60 * 60 * 24 * 7,
      path: '/',
    });
  };

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // --- Public Overview (Landing Page stats from real trained models) ---
  app.get('/api/public/overview', (_req, res) => {
    const pickSelected = (bundle: typeof mlSystem.diabetes) => {
      const selected = bundle.evaluations.find((e) => e.isSelected)!;
      return {
        condition: bundle.condition,
        title: bundle.metadata.title,
        datasetName: bundle.metadata.datasetName,
        totalRows: bundle.metadata.totalRows,
        selectedAlgorithm: selected.algorithmName,
        rocAuc: selected.rocAuc,
        f1Score: selected.f1Score,
        brierScore: selected.brierScore,
      };
    };

    res.json({
      trainedAt: mlSystem.trainedAt,
      conditions: [pickSelected(mlSystem.diabetes), pickSelected(mlSystem.cardiovascular)],
    });
  });

  // --- Authentication Endpoints ---
  app.post('/api/auth/register', async (req, res) => {
    try {
      const parsed = validateRegistration(req.body ?? {});
      if (!parsed.data) {
        res.status(400).json({ error: parsed.errors[0].message, issues: parsed.errors });
        return;
      }

      const existing = await findUserByEmail(parsed.data.email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const user = await registerUser({
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        passwordHash: hashPassword(parsed.data.password),
      });

      await logAuditEvent({
        userId: user.id,
        action: 'USER_REGISTERED',
        resourceType: 'user',
        metadata: { role: user.role },
      });

      const token = signSessionToken({
        userId: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      });
      setSessionCookie(req, res, token);

      res.status(201).json({
        user: { id: user.id, fullName: user.fullName, email: user.email, role: user.role },
        token,
      });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Unable to complete registration.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const user = await findUserByEmail(email);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      await logAuditEvent({
        userId: user.id,
        action: 'USER_SIGNED_IN',
        resourceType: 'session',
        metadata: { role: user.role },
      });

      const token = signSessionToken({
        userId: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      });
      setSessionCookie(req, res, token);

      res.json({
        user: { id: user.id, fullName: user.fullName, email: user.email, role: user.role },
        token,
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Unable to sign in.' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
      path: '/',
    });
    res.json({ ok: true });
  });

  app.get('/api/auth/me', async (req, res) => {
    try {
      const token = extractTokenFromRequest(req);
      if (!token) {
        res.json({ user: null });
        return;
      }
      const payload = verifySessionToken(token);
      if (!payload) {
        res.json({ user: null });
        return;
      }
      const user = await findUserById(payload.userId);
      if (!user) {
        res.json({ user: null });
        return;
      }
      res.json({
        user: { id: user.id, fullName: user.fullName, email: user.email, role: user.role },
      });
    } catch {
      res.json({ user: null });
    }
  });

  // --- Dashboard Summary ---
  const handleDashboard = async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const records = await listUserPredictions(req.user!.userId);
      const totalPredictions = records.length;

      const riskCounts = {
        'Low Risk': 0,
        'Moderate Risk': 0,
        'High Risk': 0,
      };
      const conditionCounts = {
        diabetes: 0,
        cardiovascular: 0,
      };

      let probSum = 0;
      for (const r of records) {
        riskCounts[r.riskCategory] = (riskCounts[r.riskCategory] ?? 0) + 1;
        conditionCounts[r.condition] = (conditionCounts[r.condition] ?? 0) + 1;
        probSum += r.probability;
      }

      res.json({
        totalPredictions,
        averageProbability:
          totalPredictions > 0 ? Number((probSum / totalPredictions).toFixed(4)) : 0,
        riskDistribution: [
          { category: 'Low Risk', count: riskCounts['Low Risk'] },
          { category: 'Moderate Risk', count: riskCounts['Moderate Risk'] },
          { category: 'High Risk', count: riskCounts['High Risk'] },
        ],
        conditionDistribution: [
          { condition: 'diabetes', label: 'Type 2 Diabetes Risk', count: conditionCounts.diabetes },
          {
            condition: 'cardiovascular',
            label: 'Cardiovascular Disease Risk',
            count: conditionCounts.cardiovascular,
          },
        ],
        recentPredictions: records.slice(0, 5),
      });
    } catch (err) {
      console.error('Dashboard error:', err);
      res.status(500).json({ error: 'Failed to load dashboard metrics.' });
    }
  };

  app.get('/api/dashboard', requireAuth, handleDashboard);
  app.get('/api/dashboard/summary', requireAuth, handleDashboard);

  // --- Prediction Inference + SHAP + Persistence ---
  const handlePredict = (forcedCondition?: 'diabetes' | 'cardiovascular') => {
    return async (req: AuthenticatedRequest, res: express.Response) => {
      try {
        const payloadBody = forcedCondition
          ? { ...(req.body ?? {}), condition: forcedCondition }
          : (req.body ?? {});

        const validated = validateAssessmentRequest(payloadBody);
        if (validated.errors.length > 0) {
          res.status(400).json({
            error: validated.errors[0].message,
            issues: validated.errors,
          });
          return;
        }

        const result =
          validated.condition === 'diabetes'
            ? predictDiabetesRisk(validated.diabetesInput!, validated.algorithm)
            : predictCardiovascularRisk(validated.cardioInput!, validated.algorithm);

        const rawInputs =
          validated.condition === 'diabetes'
            ? (validated.diabetesInput as unknown as Record<string, unknown>)
            : (validated.cardioInput as unknown as Record<string, unknown>);

        const savedRecord = await saveUserPrediction(req.user!.userId, rawInputs, result);

        await logAuditEvent({
          userId: req.user!.userId,
          action: 'ASSESSMENT_COMPLETED',
          resourceType: 'prediction',
          metadata: {
            condition: result.condition,
            riskCategory: result.riskCategory,
            algorithm: result.algorithm,
          },
        });

        res.status(201).json({
          prediction: result,
          record: savedRecord,
        });
      } catch (err) {
        console.error('Prediction error:', err);
        res.status(500).json({ error: 'Unable to compute risk prediction.' });
      }
    };
  };

  app.post('/api/predict', requireAuth, handlePredict());
  app.post('/api/predict/diabetes', requireAuth, handlePredict('diabetes'));
  app.post('/api/predict/cardiovascular', requireAuth, handlePredict('cardiovascular'));

  // --- Prediction History ---
  const handleListHistory = async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const records = await listUserPredictions(req.user!.userId);
      res.json({ predictions: records });
    } catch (err) {
      console.error('History error:', err);
      res.status(500).json({ error: 'Unable to load prediction history.' });
    }
  };

  app.get('/api/predictions', requireAuth, handleListHistory);
  app.get('/api/predictions/history', requireAuth, handleListHistory);

  app.get('/api/predictions/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid prediction ID.' });
        return;
      }
      const record = await getPredictionById(req.user!.userId, id);
      if (!record) {
        res.status(404).json({ error: 'Prediction record not found.' });
        return;
      }
      res.json({ record });
    } catch (err) {
      console.error('Prediction fetch error:', err);
      res.status(500).json({ error: 'Unable to retrieve prediction record.' });
    }
  });

  app.delete('/api/predictions/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid prediction ID.' });
        return;
      }
      const deleted = await deletePredictionById(req.user!.userId, id);
      if (!deleted) {
        res.status(404).json({ error: 'Prediction record not found.' });
        return;
      }
      await logAuditEvent({
        userId: req.user!.userId,
        action: 'ASSESSMENT_DELETED',
        resourceType: 'prediction',
        metadata: { predictionId: id },
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('Prediction delete error:', err);
      res.status(500).json({ error: 'Unable to delete prediction record.' });
    }
  });

  // --- Admin Summary & Model Benchmarks (Strict RBAC Admin-Only) ---
  const handleAdminSummary = async (_req: AuthenticatedRequest, res: express.Response) => {
    try {
      const stats = await getSystemAggregateStats();
      res.json({
        trainedAt: mlSystem.trainedAt,
        conditions: {
          diabetes: {
            metadata: mlSystem.diabetes.metadata,
            evaluations: mlSystem.diabetes.evaluations,
            selectedAlgorithm: mlSystem.diabetes.selectedAlgorithm,
          },
          cardiovascular: {
            metadata: mlSystem.cardiovascular.metadata,
            evaluations: mlSystem.cardiovascular.evaluations,
            selectedAlgorithm: mlSystem.cardiovascular.selectedAlgorithm,
          },
        },
        aggregateStats: stats,
      });
    } catch (err) {
      console.error('Admin metrics error:', err);
      res.status(500).json({ error: 'Unable to load admin summary.' });
    }
  };

  app.get('/api/admin/summary', requireAuth, requireAdmin, handleAdminSummary);
  app.get('/api/admin/metrics', requireAuth, requireAdmin, handleAdminSummary);

  // --- Vite Dev Middleware or Static Production Build ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`HealthPredict AI server listening on http://localhost:${port}`);
  });
}

bootstrapServer();
