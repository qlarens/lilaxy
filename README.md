![Lilaxy — your projects, connected: canvas, kanban boards, releases, notes and calendar in one workspace](docs/banner.png)

# Lilaxy

![version](https://img.shields.io/badge/version-1.3.5-blue?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-24-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-11.25.0-F69220?style=flat-square&logo=pnpm&logoColor=white)
![MariaDB](https://img.shields.io/badge/MariaDB-10.6%2B-003545?style=flat-square&logo=mariadb&logoColor=white)

A personal space for your projects: a canvas with cards and connections, kanban boards, versions and release notes, notes, a calendar with shifts, and shared projects. The interface is available in Russian, Ukrainian and English.

## Getting started

Requires Node.js 24, pnpm 11.25.0 and MariaDB 10.6+.

```sh
cp .env.example .env               # set DB_PASSWORD
pnpm install --frozen-lockfile
node --env-file=.env server.mjs    # http://localhost:4173
pnpm test
```

Server, domain, nginx, HTTPS and automatic deployment are covered in [deploy/README.md](deploy/README.md).

## Migrations

`server/schema.sql` only creates missing tables; the application's database user has no `ALTER` privilege. Changes to existing tables are applied manually by the database administrator before an update:

- [001-display-name.sql](server/migrations/001-display-name.sql)

## Project structure

- `dist/` — source of the browser app (ES modules, no build step). The one exception is `dist/markdown-editor.js`, which is built from `src/` with `pnpm run build:editor`.
- `server/` — HTTP server on `node:http`: API, sessions and MariaDB access.
- Data is stored in MariaDB as one JSON workspace per account; shared projects are synchronized with revision checks. Backups are JSON export/import in the account settings.
- A push to `main` runs the tests and deploys (`.github/workflows/deploy.yml`).
