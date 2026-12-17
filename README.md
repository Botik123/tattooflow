# TattooFlow

Система управления тату-коворкингом: расписание сеансов, кресла, база клиентов,
депозиты и профиль мастера.

**Стек:** React 19 + Vite + TypeScript + Tailwind CSS 4 · Node.js + Express 5 +
Prisma 7 + PostgreSQL · JWT (access + refresh) + bcrypt.

---

## Возможности

| Блок | Что умеет |
| --- | --- |
| Студия | Отдельный рабочий процесс мастера: профиль студии, часы работы, сеансы без кресла |
| Расписание | Записи на день/неделю/месяц, фильтр «Студия / Коворкинг», создание, редактирование, отмена |
| Конфликты | Запрет двух записей у мастера и двух мастеров на одном кресле |
| Статусы | Запланирована → Подтверждена → Выполнена / Отменена / Неявка |
| Депозиты | Сумма и статус (ожидает / оплачен / возвращён) |
| Коворкинг | Сетка «кресла × время», бронь кресла, загрузка по дням |
| Клиенты | Поиск, история сеансов, суммы, заметки |
| Профиль | Bio, портфолио, соцсети мастера |
| Уведомления | Напоминания о записях в ближайшие 24 часа |
| Доступ | Регистрация/вход, роли `MASTER` / `CLIENT` / `ADMIN`, refresh-токены |

## Структура

```
Projeckt/
├── client/            # React SPA (Vite)
│   ├── src/api/       # axios-клиент + автообновление токена
│   ├── src/components # Layout, UI-кит, иконки
│   ├── src/lib/       # форматирование, статусы, обработка ошибок
│   └── src/pages/     # Auth, Studio, Dashboard, Clients, Workspace, AdminWorkspace, Profile
├── server/            # Express API
│   ├── prisma/        # схема БД
│   ├── src/controllers
│   ├── src/lib        # общие правила: конфликты, студия
│   ├── src/middleware # auth, валидация zod
│   ├── src/routes
│   ├── src/utils      # расчёт слотов, JWT
│   └── tests/         # jest + supertest
├── docs/DEPLOY.md     # инструкция по хостингу
├── render.yaml        # Blueprint для Render (один сервис)
└── docker-compose.yml # PostgreSQL для локальной разработки
```

## Быстрый старт

Требования: **Node.js 20+**, **Docker** (или локальный PostgreSQL).

```bash
# 1. База данных
docker compose up -d

# 2. Зависимости
npm install --prefix server
npm install --prefix client

# 3. Переменные окружения
copy server\.env.example server\.env      # Windows
# cp server/.env.example server/.env      # macOS/Linux

# 4. Схема БД
npm run db:push --prefix server

# 5. Запуск (два терминала)
npm run dev --prefix server   # http://localhost:5000
npm run dev --prefix client   # http://localhost:5173
```

Откройте http://localhost:5173, зарегистрируйтесь с ролью **Мастер** — разделы
появятся автоматически. Раздел «Студия» — отдельный рабочий процесс мастера
(сеансы на своём месте, без кресла), раздел «Коворкинг» — аренда кресел.
Коворкинг с тремя креслами создаётся при первом открытии раздела «Коворкинг»
или «Расписание».

> В dev-режиме Vite проксирует `/api` на `localhost:5000`, поэтому
> `VITE_API_URL` можно не задавать.

## Переменные окружения

**`server/.env`**

| Переменная | Назначение |
| --- | --- |
| `PORT` | Порт API (по умолчанию `5000`) |
| `DATABASE_URL` | Строка подключения PostgreSQL |
| `JWT_SECRET` | Секрет access-токена (15 мин) |
| `JWT_REFRESH_SECRET` | Секрет refresh-токена (7 дней) |
| `CORS_ORIGIN` | Источники фронтенда через запятую |
| `CLIENT_DIST` | Необязательно: путь к собранному клиенту |

**`client/.env`** (необязательно)

| Переменная | Назначение |
| --- | --- |
| `VITE_API_URL` | Базовый URL API. Пусто — относительный `/api` |

## Скрипты

| Команда | Где | Что делает |
| --- | --- | --- |
| `npm run dev` | client/server | Dev-сервер с HMR / `tsx watch` |
| `npm run build` | client/server | Production-сборка |
| `npm start` | server | Запуск собранного API |
| `npm run lint` | client | oxlint |
| `npm test` | server | Jest (42 теста) |
| `npm run db:push` | server | Применить схему Prisma к БД |

## API

Все маршруты, кроме `/api/auth/*` и `/api/health`, требуют
`Authorization: Bearer <accessToken>`.

| Метод | Маршрут | Описание |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Регистрация |
| `POST` | `/api/auth/login` | Вход |
| `POST` | `/api/auth/refresh` | Обновление пары токенов |
| `GET` | `/api/auth/me` | Текущий пользователь и профиль |
| `GET` | `/api/bookings` | Записи мастера (`?place=STUDIO\|COWORKING`) |
| `POST` | `/api/bookings` | Создать запись (`place`: `STUDIO` без кресла или `COWORKING` с креслом) |
| `PATCH` | `/api/bookings/:id` | Редактировать (можно сменить процесс `place`) |
| `PATCH` | `/api/bookings/:id/status` | Сменить статус |
| `PATCH` | `/api/bookings/:id/deposit` | Статус депозита |
| `DELETE` | `/api/bookings/:id` | Отменить |
| `GET` | `/api/studio` | Профиль студии мастера и сводка |
| `PUT` | `/api/studio` | Настройки студии: название, адрес, часы работы |
| `GET` | `/api/studio/schedule?date=` | Расписание студии на день и свободные слоты |
| `GET` | `/api/clients` | Клиенты (`?q=`) |
| `GET` | `/api/clients/:id` | Карточка клиента |
| `GET` | `/api/workspaces/seats` | Кресла |
| `GET` | `/api/workspaces/day?date=` | Сетка загрузки |
| `GET` | `/api/workspaces/seats/:id/slots?date=` | Свободные слоты |
| `POST` | `/api/workspaces/seats/:id/reserve` | Бронь кресла |
| `GET/PUT` | `/api/master` | Профиль мастера |
| `GET` | `/api/notifications` | Напоминания |
| `GET` | `/api/admin/seats` | Кресла администратора (ADMIN) |
| `GET` | `/api/admin/day?date=` | Загрузка коворкинга по дням (ADMIN) |
| `GET` | `/api/admin/masters?date=` | График мастеров (ADMIN) |
| `GET` | `/api/health` | Health-check |

## Деплой

Подробная инструкция — в [docs/DEPLOY.md](docs/DEPLOY.md).

Коротко:

- **Один сервис** (проще всего): `render.yaml` → Express отдаёт API и статику.
- **Раздельно**: фронт на Vercel/Netlify (`client/vercel.json`,
  `client/public/_redirects`), API на Render/Railway.
