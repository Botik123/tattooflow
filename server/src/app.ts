import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import authRoutes from './routes/auth.routes';
import bookingRoutes from './routes/booking.routes';
import workspaceRoutes from './routes/workspace.routes';
import masterRoutes from './routes/master.routes';
import adminRoutes from './routes/admin.routes';
import notificationRoutes from './routes/notification.routes';
import clientRoutes from './routes/client.routes';
import studioRoutes from './routes/studio.routes';

export const createApp = () => {
  const app = express();

  // За прокси (Render, Railway, nginx) нужен доверенный X-Forwarded-*
  app.set('trust proxy', 1);

  /**
   * CORS: разрешаем источники из CORS_ORIGIN и same-origin запросы
   * (когда фронтенд отдаёт этот же сервер).
   */
  const allowedOrigins = (process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin;

      if (!origin) return callback(null, { origin: true, credentials: true });

      let sameHost = false;
      try {
        sameHost = new URL(origin).host === req.headers.host;
      } catch {
        sameHost = false;
      }

      const allowed = sameHost || allowedOrigins.includes(origin);

      callback(allowed ? null : new Error(`CORS: источник ${origin} не разрешён`), {
        origin: allowed,
        credentials: true,
      });
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', uptime: process.uptime() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/workspaces', workspaceRoutes);
  app.use('/api/master', masterRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/clients', clientRoutes);
  app.use('/api/studio', studioRoutes);

  // Неизвестный API-маршрут — JSON 404 вместо HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Метод API не найден' });
  });

  /**
   * Режим «один сервис»: если собран клиент (client/dist),
   * Express отдаёт статику и SPA-fallback на index.html.
   */
  const clientDist = process.env.CLIENT_DIST
    ? path.resolve(process.env.CLIENT_DIST)
    : path.resolve(__dirname, '../../client/dist');

  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist));

    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });

    console.log(`Статика клиента подключена: ${clientDist}`);
  }

  // Единая обработка ошибок (в т.ч. отклонённых CORS-запросов)
  app.use(
    (err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      console.error(err.message);
      res.status(403).json({ error: err.message || 'Запрос отклонён' });
    },
  );

  return app;
};

export default createApp;