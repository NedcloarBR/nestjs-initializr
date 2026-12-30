# 🗺️ Plugin Roadmap

This document lists the modules the generator offers and the ones planned next. Official NestJS packages come first; a community package is only added when there is no official one for the job.

## 📦 Current Modules

### Always generated

- `core` - Base NestJS project structure
- `linter-formatter` - Biome, ESLint + Prettier or oxlint + Prettier
- `test-runner` - Jest or Vitest
- `docker` - Hardened Dockerfile and docker-compose.yml built from what every module needs
- `extra` - CORS, Helmet, Compression and Validation

### Selectable

| Module | Description | Options |
|--------|-------------|---------|
| `config` | Typed configuration namespaces, validated at startup | - |
| `toolkit` | `@nedcloarbr/nestjs-toolkit` integration | - |
| `husky` | Git hooks with lint-staged and commitlint | - |
| `github-actions` | CI workflow (lint, build, tests, Docker image) and Dependabot | CI, Dependabot |
| `devcontainer` | Development container with the editor extensions; with Docker, beside the services of the compose file | - |
| `swagger` | OpenAPI documentation with ui, json and yaml endpoints | Scalar API Reference |
| `graphql` | GraphQL API, code-first | Apollo or Mercurius |
| `i18n` | `@nestjs/i18n` on NestJS 12, `nestjs-i18n` on NestJS 11 | Languages, resolvers |
| `http-client` | `@nestjs/http-client` on NestJS 12, `@nestjs/axios` on NestJS 11 | - |
| `health` | `@nestjs/terminus`: memory, disk, and the project's databases, Elasticsearch, Discord, Lavalink, WhatsApp (chosen indicators) | - |
| `throttler` | Rate limiting with `@nestjs/throttler`: a single or tiered limits, counted in memory or Redis | - |
| Logger (`logger` in the metadata: `pino`, `winston` or `native`) | The same JSON lines whatever the library, with the id of the request and secrets hidden; `LOG_LEVEL` | What to log (requests, user, IP and browser, query, body); daily files by subject; log viewer at `/logs` |
| Validation (`validator` in the metadata: `class-validator`, `zod`, `valibot`, `arktype`) | Request bodies, queries and environment variables validated and documented with the chosen library; Standard Schema ones on NestJS 12 | - |
| `cls` | Request context with `nestjs-cls`: id, user, job and your own fields; every logger turns it on | - |
| `schedule` | Cron jobs, intervals and timeouts | - |
| `event-emitter` | Events inside the app with `@nestjs/event-emitter` | - |
| `cqrs` | Commands, queries and events with `@nestjs/cqrs` | - |
| `websockets` | Real-time gateways | Socket.IO or ws |
| `microservices` | Hybrid app with a message transport | TCP, gRPC, Redis, RabbitMQ, NATS, Kafka or MQTT |
| `serve-static` | Serves the `public` folder (SPA fallback, API keeps 404) | - |
| `cache` | `@nestjs/cache-manager` | Memory or Redis |
| `bullmq` | Job queues in Redis with `@nestjs/bullmq` | Bull Board behind Basic auth (Express/Fastify) |
| `elasticsearch` | `@nestjs/elasticsearch` with a single-node server | - |
| `mail` | `@nestjs/mail` with HTML templates: `.eml` files in development; SMTP (Mailpit in Docker), Resend, SendGrid, Postmark, SES | - |
| `storage` | `@nestjs/storage` with signed download URLs, local folder and/or S3-compatible (NestJS 12) | - |
| `authentication` | `@nestjs/authentication`: sign-up, sign-in, session cookies (CSRF) and/or JWT with rotating refresh tokens, sessions and tokens in Redis or memory, accounts in the database of the project, optional demo accounts (NestJS 12) | Authorization (`@nestjs/authorization` policies, roles) |
| `locks` | `@nestjs/locks`: scheduled jobs on one instance (`@OnOneInstance`, `@WithoutOverlapping`), leases with fencing tokens in Redis, PostgreSQL through TypeORM (with the migration) or memory | Store: Redis, TypeORM or memory |
| `resilience` | `@nestjs/resilience`: defaults and one preset per dependency (timeout, retry, circuit breaker), breaker transitions logged (NestJS 12) | Breaker logger |
| `idempotency` | `@nestjs/idempotency`: each `Idempotency-Key` runs the handler once and retries get the stored response; records in Redis, PostgreSQL through TypeORM (with the migration and an hourly pruning job) or memory; keys separated per user with `authentication` | Store: Redis, TypeORM or memory |
| `outbox` | `@nestjs/outbox`: messages committed with your data in the TypeORM database (PostgreSQL, MySQL, MariaDB; with the migration) or in memory, relayed with retries; optional dead-letter routes behind a token | Store: TypeORM or memory; dead-letter routes |
| `workflows` | `@nestjs/workflows`: durable steps, signals, timers and compensation, with the instances in the TypeORM database (PostgreSQL, MySQL; with the migration) or in memory; optional nightly retention workflow | Store: TypeORM or memory; nightly retention |
| `webhooks` (NestJS 12, Node.js 22+) | `@nestjs/webhooks`: signed webhooks with retries and a delivery log, sent through the outbox (turned on with it), and incoming ones verified on the raw body; TypeORM (PostgreSQL, MySQL; with the migration) or in memory; optional routes to subscribe and follow deliveries, behind a token | Store: TypeORM or memory; subscription routes |
| `mcp` (NestJS 12) | `@nestjs/mcp`: methods of the providers as tools, resources and prompts for AI assistants at `/mcp`, behind an API key or the access tokens of an identity provider (OAuth 2.1); optional stdio entry point (`dist/stdio.js`) | API key or OAuth; stdio entry point |
| `ai` (NestJS 12, Node.js 22+) | `@nestjs/ai`: models by name with timeouts, retries, a token budget per call and fallback between providers (Anthropic, OpenAI, Google, any server with the OpenAI API); optional token usage log | Providers; usage log |
| `observe` | `@nestjs/observe`: requests, jobs, queries and errors in the NestJS Observe dashboard, silent until the keys exist; optional source lines around errors and log forwarding | Source lines around errors; log forwarding |
| `sentry` | Errors, traces and profiles with `@sentry/nestjs` 11; leaves the traces to OpenTelemetry when both are on | Profiling |
| `opentelemetry` | Traces, metrics and logs (Pino or Winston) over OTLP, with Grafana (`grafana/otel-lgtm`) in Docker | Traces, metrics and logs |

### Modules together

Generated projects have no business example. What a module gains from the others:

| Modules | What comes ready |
|---|---|
| `authentication` + a database | Accounts, with their table and migration, in the project's database |
| `authentication` + `mail` | Welcome mail and password reset by link |
| `mail` + `bullmq` | Every mail goes through a queue, shown in Bull Board |
| `mail` + `outbox` | `MailService.sendAfterCommit()`: the mail leaves only if the transaction commits |
| `authentication` + `throttler` | A lower limit on sign-up, sign-in and password reset |
| `throttler`, `locks`, `idempotency`, `authentication` on Redis | One shared client |
| `health` + any service | Checks of the database, Redis, the message broker, Elasticsearch, Discord, Lavalink and WhatsApp |
| a logger + `authentication` | Sign-ins, refused requests and password changes in the `security` file; the user in each line |
| a logger or `cls` + `schedule`, `mail` on `bullmq` | Each run has its own id and name in the lines, and the last one says how it ended |
| `cls` + TypeORM transactions | One context for both |
| `schedule` + `locks` | Each job runs on one instance |
| `sentry` / `opentelemetry` + `schedule`, `bullmq` | Errors and traces of jobs, also outside HTTP |
| `swagger` + any module | Routes, headers and sign-in documented |

A module with nothing to link comes configured, with a snippet in the README.

### Databases

Each module manages its own database; several can share one server (each gets its own database on it).

| Module | Databases |
|--------|-----------|
| `nestjs-prisma` / `prisma-standalone` | PostgreSQL, MySQL, MariaDB, SQL Server, SQLite (the two Prisma setups conflict). Migrations with `npm run db:migrate`, run by the container at startup |
| `typeorm` | PostgreSQL, MySQL, MariaDB, SQL Server, SQLite. Extensions: migrations (TypeORM CLI scripts, schema only through migrations), seeds (`npm run seed`), transactions (`@nestjs-cls/transactional`), pagination (generated `PageQueryDto` + `paginate()`), snake_case naming strategy |
| `drizzle` | PostgreSQL, MySQL, SQLite (`@nestjs/drizzle`). Drizzle Kit scripts (`db:generate`, `db:migrate`, `db:push`, `db:studio`). Extensions: migrate on startup, seeds (`npm run db:seed`) |
| `sequelize` | PostgreSQL, MySQL, MariaDB, SQL Server, SQLite |
| `mongoose` | MongoDB |

### Bots

| Module | Description | Options |
|--------|-------------|---------|
| `necord` | Discord bot with slash commands | Intents, extensions |
| `necord-localization` | Translated Discord commands | (Necord extension) |
| `necord-pagination` | Paginated embeds | (Necord extension) |
| `necord-lavalink` | Music player with a Lavalink 4 server in Docker | (Necord extension) Lavalink plugins |
| `nestwhats` | WhatsApp bot | whatsapp-web.js and/or Baileys; Baileys session in files, Prisma, TypeORM, Sequelize or Mongoose |

#### Lavalink plugins

Only plugins that `lavalink-client` supports are offered. They are declared in `application.yml` (Lavalink downloads them on startup) and baked into the read-only Docker image.

| Plugin | What it adds | Used through `lavalink-client` |
|--------|--------------|--------------------------------|
| YouTube | YouTube and YouTube Music source | `ytsearch` / `ytmsearch` |
| LavaSrc | Spotify links and searches | `spsearch` |
| LavaSearch | Albums, artists and playlists in one search | `node.lavaSearch()` |
| LavaLyrics | `/lyrics` command (LRCLIB, through LavaSrc) | `player.getCurrentLyrics()` |
| SponsorBlock | Skips sponsored segments of YouTube videos | `player.setSponsorBlock()` |
| DuncteBot | TikTok, Mixcloud, Reddit and other sites; text to speech with `speak:` | `speak` source |
| LavaDSPX | High-pass, low-pass, normalization and echo filters | `filterManager.lavalinkLavaDspxPlugin` |

Left out: Google Cloud TTS and Java Timed Lyrics (archived), Lyrics.kt and XM (not supported by `lavalink-client`).

---

## 🟡 Next: community packages

| Plugin | Description |
|--------|-------------|
| `cls` | Request context with `nestjs-cls` |
| `nest-commander` | CLI commands |
| `mikro-orm` | MikroORM |
| `better-auth` | Authentication with Better Auth |

---

## 🏗️ Next: infrastructure

Choices about where and how the project runs, besides the containers it already has (Mailpit, MinIO and the Grafana stack of OpenTelemetry are in their modules). Each one follows the rules of `addDocker()`: hardened containers, ports of auxiliary services on `127.0.0.1`, health checks.

| Plugin | Description | Options |
|--------|-------------|---------|
| `reverse-proxy` | A container in front of the app: TLS, compression, request size and timeouts, static files; the app stops publishing its port and trusts the proxy headers (`trustProxy` on Fastify, `trust proxy` on Express) | nginx, Caddy (automatic TLS), Traefik |
| `admin-tools` | Interfaces for the services of the project, only in development (a compose profile) | Adminer or pgAdmin, RedisInsight, Kafka UI, NATS dashboard |
| `kubernetes` | Deployment, Service, Ingress, probes from the health routes, ConfigMap and Secret from `.env.example` | Plain manifests, Kustomize, Helm chart |
| `backups` | Scheduled dumps of the project's databases, kept in a volume or in the storage bucket | PostgreSQL, MySQL, MongoDB |
| `load-testing` | k6 scripts for the routes the project has (health, auth), run by a script and in CI | - |

---

## 💡 Advanced Ideas

| Plugin | Description |
|--------|-------------|
| `monorepo` | Nx/Turborepo setup with multiple apps |
| `serverless` | AWS Lambda, Vercel, or Netlify deployment |

---

## 🤝 Contributing

Want to implement a plugin? Check out [creating-plugins.md](./creating-plugins.md) for the development guide.

### Plugin Structure

```
plugins/
└── plugin-name/
    ├── index.ts
    ├── plugin-name.plugin.ts
    └── templates/
        ├── index.ts
        └── plugin-name.templates.ts
```

### Plugin Requirements

1. Extend `BasePlugin`
2. Use the `@Plugin` decorator with its metadata (and `options` for user choices)
3. Implement `shouldActivate(ctx: GeneratorContext): boolean`
4. Implement `protected onGenerate(): void`
5. Add the module name to `MODULE_NAMES` and mirror it (and its options) in the frontend
