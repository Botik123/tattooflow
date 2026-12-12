# TattooFlow

Веб-приложение для тату-мастеров и организаторов коворкинг-пространств.

## Технологии
- **Frontend**: React + Vite + TypeScript + Tailwind CSS
- **Backend**: Node.js + Express + TypeScript + Prisma
- **Database**: PostgreSQL
- **Auth**: JWT (access + refresh) + bcrypt

## Структура проекта
tattooflow/
├── client/ # Frontend (React)
├── server/ # Backend (Express)
├── docs/ # Документация, ER-диаграммы
└── docker-compose.yml

## Быстрый старт
```bash
# 1. Поднять БД
docker-compose up -d

# 2. Установить зависимости
cd server && npm install
cd ../client && npm install

# 3. Запустить миграции
cd server && npx prisma migrate dev

# 4. Запустить серверы
cd server && npm run dev
cd client && npm run dev

Документация
Техническое задание (будет добавлено)

API-спецификация (в разработке)


**3. `.editorconfig`**
```ini
root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
indent_style = space
indent_size = 2
trim_trailing_whitespace = true

[*.md]
trim_trailing_whitespace = false