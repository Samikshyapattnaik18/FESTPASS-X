import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = 3000;

// Read public projectId from firebase-applet-config.json strictly for ID token verification (requires no IAM role)
function getFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
    return raw.projectId && raw.projectId !== 'remixed-project-id' ? raw.projectId : null;
  } catch {
    return null;
  }
}

const projectId = getFirebaseProjectId();
const adminApp = projectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId })
  : null;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  // Basic security headers (never set X-Frame-Options because preview runs in an iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Health & Firebase configuration check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      firebaseProjectConfigured: Boolean(projectId),
      timestamp: new Date().toISOString(),
    });
  });

  // Server-side Firebase ID token verification (uses public Google keys, requires NO IAM permissions)
  app.post('/api/auth/verify-token', async (req, res) => {
    if (!adminApp) {
      res.status(503).json({ error: 'Firebase project configuration is missing on the server.' });
      return;
    }

    const authHeader = req.headers.authorization;
    const bodyToken =
      req.body && typeof (req.body as Record<string, unknown>).idToken === 'string'
        ? ((req.body as Record<string, unknown>).idToken as string).trim()
        : '';

    const idToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : bodyToken;

    if (!idToken) {
      res.status(401).json({ error: 'Missing Firebase ID token.' });
      return;
    }

    try {
      const decoded = await getAdminAuth(adminApp).verifyIdToken(idToken);
      res.json({
        verified: true,
        uid: decoded.uid,
        email: decoded.email || null,
        emailVerified: Boolean(decoded.email_verified),
        issuer: decoded.iss,
      });
    } catch {
      res.status(401).json({ error: 'Invalid or expired Firebase ID token.' });
    }
  });

  // Vite dev middleware or production static build
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FESTPASS X server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
