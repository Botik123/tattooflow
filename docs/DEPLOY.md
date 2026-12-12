# Деплой TattooFlow

Документ описывает три сценария: быстрый (один сервис на Render), раздельный
(фронт на Vercel + API на Render) и собственный сервер.

---

## 0. Что понадобится

- Аккаунт на хостинге: [Render](https://render.com) и/или [Vercel](https://vercel.com)
- Репозиторий на GitHub/GitLab с этим проектом
- PostgreSQL: managed-база Render, [Neon](https://neon.tech) или [Supabase](https://supabase.com)
- Node.js 20+ (для локальной проверки сборки)

Секреты JWT можно сгенерировать так:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

## 1. Вариант A — один сервис на Render (рекомендуется)

Express отдаёт и API (`/api/*`), и собранный React (`client/dist`). Один домен,
CORS настраивать не нужно.

### 1.1. Пуш репозитория

```bash
git add .
git commit -m "Подготовка к деплою"
git push origin main
```

### 1.2. Blueprint

1. Render → **New** → **Blueprint**.
2. Выберите репозиторий — Render прочитает `render.yaml` из корня.
3. Проверьте план (Free) и нажмите **Apply**.

Blueprint создаст:

- web-сервис `tattooflow`;
- PostgreSQL `tattooflow-db`;
- переменные `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `NODE_ENV`.

Команды из `render.yaml`:

```text
build: npm ci --prefix client && npm run build --prefix client
       && npm ci --prefix server && npm run build --prefix server
start: npm run db:push --prefix server && npm start --prefix server
```

`prisma db push` при старте создаёт таблицы (идемпотентно).

### 1.3. Проверка

1. Дождитесь статуса **Live**.
2. Откройте `https://<имя>.onrender.com/api/health` — должно вернуться
   `{"status":"ok",...}`.
3. Откройте корень сайта, зарегистрируйте мастера.

### 1.4. Обновления

Каждый `git push` в `main` запускает пересборку. Схема БД применяется при старте.

> На Free-плане сервис «засыпает» после простоя — первый запрос может занять
> 30–60 секунд. База Render Free удаляется через 90 дней.

---

## 2. Вариант B — Vercel (фронт) + Render (API)

Подходит, если нужен CDN и мгновенные деплои фронтенда.

### 2.1. API на Render

1. Render → **New** → **Web Service** → репозиторий.
2. Настройки:

| Параметр | Значение |
| --- | --- |
| Root Directory | `server` |
| Build Command | `npm ci && npm run build` |
| Start Command | `npm run db:push && npm start` |
| Health Check Path | `/api/health` |

3. Переменные окружения:

```text
NODE_ENV=production
DATABASE_URL=postgresql://...        # Neon/Supabase/Render
JWT_SECRET=<случайная строка>
JWT_REFRESH_SECRET=<случайная строка>
CORS_ORIGIN=https://<ваш-проект>.vercel.app
```

4. Запишите URL API, например `https://tattooflow-api.onrender.com`.

### 2.2. Фронтенд на Vercel

1. Vercel → **Add New** → **Project** → репозиторий.
2. **Root Directory** — `client` (Framework Preset: Vite определится сам).
3. Переменная окружения:

```text
VITE_API_URL=https://tattooflow-api.onrender.com/api
```

4. Deploy. Файл `client/vercel.json` уже содержит SPA-rewrite на `index.html`.

> `VITE_API_URL` встраивается в бандл на этапе сборки. После изменения
> переменной нужно сделать **Redeploy**.

### 2.3. Netlify вместо Vercel

- Base directory: `client`
- Build command: `npm run build`
- Publish directory: `client/dist`
- Environment: `VITE_API_URL=...`
- SPA-редиректы уже лежат в `client/public/_redirects`.

---

## 3. Вариант C — собственный сервер / Docker

```bash
# 1. Сборка
npm ci --prefix client && npm run build --prefix client
npm ci --prefix server && npm run build --prefix server

# 2. Переменные
cp server/.env.example server/.env   # заполните DATABASE_URL и секреты

# 3. Схема и запуск
npm run db:push --prefix server
NODE_ENV=production npm start --prefix server
```

Сервер отдаст `client/dist` автоматически (путь по умолчанию
`server/dist/../../client/dist`). Если статика лежит в другом месте — задайте
`CLIENT_DIST=/абсолютный/путь/к/dist`.

Для PostgreSQL локально:

```bash
docker compose up -d
```

Перед сервером поставьте nginx/Caddy с HTTPS и проксированием на `:5000`.

---

## 4. Чек-лист после деплоя

- [ ] `/api/health` отвечает `200`
- [ ] Регистрация мастера проходит, токены сохраняются
- [ ] Создаётся запись, конфликт по времени возвращает `400`
- [ ] Раздел «Коворкинг» создаёт кресла
- [ ] Обновление страницы (F5) на `/dashboard` не даёт 404
- [ ] `JWT_SECRET` и `JWT_REFRESH_SECRET` — уникальные, не из `.env.example`
- [ ] `server/.env` не попал в репозиторий

---

## 5. Частые проблемы

| Симптом | Причина | Решение |
| --- | --- | --- |
| `CORS: источник … не разрешён` | Домен фронта не в `CORS_ORIGIN` | Добавьте origin (со схемой `https://`) |
| 404 при обновлении страницы | Нет SPA-fallback | Вариант A — он встроен; Vercel — `vercel.json`; Netlify — `_redirects` |
| `Can't reach database server` | Неверный `DATABASE_URL` / база спит | Проверьте строку, SSL-параметры (`?sslmode=require`) |
| `Prisma Client did not initialize` | Не выполнен `prisma generate` | `npm run build` вызывает generate; проверьте build-лог |
| Все запросы `401` | Истёк access и не обновился refresh | Проверьте `JWT_REFRESH_SECRET` и `/api/auth/refresh` |
| Пустая страница после деплоя | Собран не тот каталог | Build должен создать `client/dist` |
| Долгий первый ответ (Render Free) | Сервис спал | Это нормально для бесплатного плана |

---

## 6. Безопасность

- Секреты JWT храните только в переменных окружения хостинга.
- Используйте HTTPS — токены передаются в заголовке `Authorization`.
- Не коммитьте `.env`: он в `.gitignore`, шаблоны — `.env.example`.
- Для продакшена замените `prisma db push` на миграции:
  `npx prisma migrate deploy` (потребуется папка `prisma/migrations`).
- Ограничьте `CORS_ORIGIN` конкретными доменами.
