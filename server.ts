import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { connectDatabase, getDatabaseStatus } from './server/db';
import authRoutes from './server/routes/authRoutes';
import adminRoutes from './server/routes/adminRoutes';
import projectRoutes from './server/routes/projectRoutes';
import subjectRoutes from './server/routes/subjectRoutes';
import studentRoutes from './server/routes/studentRoutes';
import markEntryRoutes from './server/routes/markEntryRoutes';
import resultRoutes from './server/routes/resultRoutes';
import { requireAuth, requireAdmin, requireProjectOwnership } from './server/middleware/auth';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  await connectDatabase();

  const app = express();
  app.set('trust proxy', 1);
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  app.use(express.json());

  // Public & Auth Routes
  app.use('/api/auth', authRoutes);

  // Admin Routes (requires authenticated admin role)
  app.use('/api/admin', requireAuth, requireAdmin, adminRoutes);

  // Protected API Routes (strictly isolated per authenticated user)
  app.use('/api/projects', requireAuth, projectRoutes);
  app.use('/api/projects/:projectId/subjects', requireAuth, requireProjectOwnership, subjectRoutes);
  app.use('/api/projects/:projectId/students', requireAuth, requireProjectOwnership, studentRoutes);
  app.use('/api/projects/:projectId/mark-entries', requireAuth, requireProjectOwnership, markEntryRoutes);
  app.use('/api/projects/:projectId/results', requireAuth, requireProjectOwnership, resultRoutes);

  // Health check endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      database: getDatabaseStatus(),
      timestamp: new Date().toISOString()
    });
  });

  // Fallback error handler for offline MongoDB errors
  app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (
      err?.name === 'MongooseError' ||
      err?.name === 'MongoNetworkError' ||
      err?.message?.includes('buffering timed out')
    ) {
      return res.status(503).json({
        error: 'ডাটাবেস সাময়িকভাবে সংযোগ বিচ্ছিন্ন রয়েছে। অনুগ্রহ করে কিছুক্ষণ পর পুনরায় চেষ্টা করুন।'
      });
    }
    next(err);
  });

  // Development vs Production serving
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  } else {
    // Dynamic import of Vite in dev
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
