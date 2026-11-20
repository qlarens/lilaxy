# Lilaxy

[![Test and deploy](https://github.com/qlarens/lilaxy/actions/workflows/deploy.yml/badge.svg)](https://github.com/qlarens/lilaxy/actions/workflows/deploy.yml)
![version](https://img.shields.io/badge/version-1.3.5-blue)
![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-11.25.0-F69220?logo=pnpm&logoColor=white)
![MariaDB](https://img.shields.io/badge/MariaDB-10.6%2B-003545?logo=mariadb&logoColor=white)

Личное пространство для проектов: холст с карточками и связями, канбан-доски, версии и отчёты о выпусках, заметки, календарь и смены, совместные проекты. Интерфейс на ru, uk и en.

## Запуск

Нужны Node.js 24, pnpm 11.25.0 и MariaDB 10.6+.

```sh
cp .env.example .env               # укажите DB_PASSWORD
pnpm install --frozen-lockfile
node --env-file=.env server.mjs    # http://localhost:4173
pnpm test
```

Сервер, домен, nginx, HTTPS и автодеплой — в [deploy/README.md](deploy/README.md).

## Миграции

`server/schema.sql` только создаёт отсутствующие таблицы; у пользователя приложения нет права `ALTER`. Изменения существующих таблиц применяет администратор БД вручную перед обновлением:

- [001-display-name.sql](server/migrations/001-display-name.sql)

## Устройство

- `dist/` — исходники браузерного приложения (ES-модули без сборки). Исключение — `dist/markdown-editor.js`: собирается из `src/` командой `pnpm run build:editor`.
- `server/` — HTTP-сервер на `node:http`, API, сессии, работа с MariaDB.
- Данные хранятся в MariaDB как JSON-пространство на аккаунт; общие проекты синхронизируются с проверкой ревизий. Резервные копии — экспорт/импорт JSON в настройках аккаунта.
- Push в `main` запускает тесты и деплой (`.github/workflows/deploy.yml`).
