import './env';
import { createApp } from './app';
import { backfillBookingPlaces } from './lib/studio';

const PORT = Number(process.env.PORT) || 5000;

const start = async () => {
  // Для БД с прежней версии: записи с креслом — это коворкинг
  try {
    await backfillBookingPlaces();
  } catch (error) {
    console.error('Не удалось выполнить бэкфилл рабочих процессов записей', error);
  }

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
};

void start();