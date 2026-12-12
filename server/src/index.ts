import './env';
import { createApp } from './app';

const PORT = Number(process.env.PORT) || 5000;

const app = createApp();

const server = app.listen(PORT, () => {
  console.log(`TattooFlow API запущен на порту ${PORT}`);
});

// Корректное завершение: даём открытым соединениям закрыться
const shutdown = () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);