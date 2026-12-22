# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project context (TCC)

This project is the **TCC (Trabalho de Conclusão de Curso)** of **Miguel Alexandre Uhlein**, submitted to **Faculdade de Tecnologia SENAI Porto Alegre** for the course *Análise e Desenvolvimento de Sistemas* (Curricular Unit S096).

**Title:** Desenvolvimento de uma Ferramenta Web para Geração Modular e Personalizável de Boilerplates do Framework NestJS

**Problem being solved:** The absence of a tool that automates and standardizes NestJS project creation — making setup slow, repetitive, and error-prone, especially in multi-service or multi-team environments.

**Core deliverables (specific objectives from the proposal):**
- Intuitive web UI for configuring and generating projects
- Selection of modules, dependencies, and optional integrations (adapters, package managers, Node.js version, etc.)
- Automated generation of a complete, functional boilerplate as a downloadable ZIP
- Apply NestJS architecture best practices
- Validate the tool with real developers (surveys/forms)
- Publish as open-source

## Commands

**Install:** `yarn install`

**Dev servers:**
- `yarn nx serve backend` / `yarn nx serve frontend`
- Both at once: `yarn nx run-many -t serve`

**Build:** `yarn nx build <project>` (projects: `backend`, `frontend`)

**Tests:**
- Unit: `yarn nx test backend` or `yarn nx test frontend`
- All projects use Vitest: `yarn nx test <project> -- -t "My test name"` / `yarn nx test <project> -- <path/relative/to/project>.spec.ts`
- E2E: `yarn nx run backend-e2e:e2e` / `yarn nx run frontend-e2e:e2e`

**Lint / format (Biome):**
- `yarn lint` — lint check
- `yarn format` — format (autofix)
- `yarn check` — lint + format + semantic checks (autofix)
- Single file: `npx biome lint path/to/file`

**Local package registry (Verdaccio):**
- `yarn nx run @nestjs-initializr/source:local-registry`

## Environment setup

```bash
cp apps/backend/.env.example apps/backend/.env.development
cp apps/frontend/.env.example apps/frontend/.env.local
```

Key backend env vars: `PORT`, `GLOBAL_PREFIX`, `CORS_ORIGIN`, `SOCKET_ADMIN_ENABLED`, `NODE_ENV`.

## Plugin architecture

The generator uses a plugin system. Plugins are auto-discovered at **startup**: `core/plugin-loader.ts` imports every `*.plugin.ts` (`*.plugin.js` once built) under `plugins/`, awaited at the top level of `generator.module.ts` — every plugin must be a `*.plugin.ts` file.

**New plugin location:** `apps/backend/src/app/modules/generator/plugins/<name>/<name>.plugin.ts`

**Plugin folder:** `<name>/<name>.plugin.ts`, `<name>/index.ts` (re-exports the plugin), `<name>/templates/<name>.templates.ts` with every template and the `<NAME>_DIR` of the generated module, and `<name>/templates/index.ts`. Lists of optional lines use `when(condition, ...items)` (`core/template-utils.ts`).

**Generated layout (lientrack style):** `src/main.ts` + `src/bootstrap/*.ts` (setup functions, `index.ts`), `src/app/` (AppModule, controller, service; `APP_MODULE_DIR`/`APP_MODULE_FILE` in `core/project-layout.ts`), `src/config/`, `src/common/{guards,...}`, `src/database/<orm>/`, `src/modules/<feature>/` with `dto/` + `index.ts` barrel and a `<feature>.constants.ts` (enums for named sets, SCREAMING_CASE values). Guards shared by modules go in `COMMON_GUARDS_DIR` (`src/common/guards`), parametrized when only a value differs (`AdminTokenGuard("OUTBOX_ADMIN_TOKEN")`); files that are not code go in `src/assets/<kind>` (`ASSETS_DIR`), whatever module writes them: translations in `assets/i18n/<language>/` (one file or folder per module: `service.json`, `whatsapp.json`, `discord/`), mail templates in `assets/mail/`; call `useAssets()`, which copies them and gives the code `ASSETS_DIR` (`src/common/assets.ts`). A module that is only one `forRoot`/`register` call has no folder: `setConstants({ package, importArray, uses })` registers it in AppModule, with its options in `src/config/<name>.options.ts` (`satisfies Parameters<typeof X.forRootAsync>[0]`); a folder exists only for providers, controllers or guards of its own; config namespaces of databases are `<orm>-database` (the root already has `drizzle.config.ts`/`prisma.config.ts`). Ports and env names of auxiliary services come from `constants/generated-services.ts` (`SERVICE_PORTS`, `ENV`).

**Selectable modules** are listed in `MODULE_NAMES` (`apps/backend/src/app/constants/modules.ts`); unknown names are rejected with 400, and the frontend `name` in `constants/modules.ts` must match the plugin name.

**No business examples:** a generated project has no products, orders or demonstration routes. Modules link to each other in their own infrastructure, and what a developer writes themselves goes in the README as a snippet (`addUsage`). What is linked:
- **Mail:** everything sends through the generated `MailService` (`mail/templates/mail-service.templates.ts`); with BullMQ it queues, with the outbox it gains `sendAfterCommit(transaction, ...)`. Callers never change. Templates are in `src/assets/mail` in the syntax of `moduleOptions.mail.templateEngine` (`native`, `handlebars`, `ejs`, `pug`; MJML is out until its parser drops the vulnerable `parse5` 7): a plugin that writes a mail describes its body once (`MailBody`) and writes it with `mailBodyFile(mailTemplateEngine(metadata), body)`.
- **Authentication:** accounts live in the project's database (`authentication/templates/users-storage.templates.ts`); with Mail it sends the welcome mail (in the same transaction as the account when accounts and outbox are both in TypeORM) and resets passwords by link; with the throttler, sign-in and the routes that send mail get `AUTH_ATTEMPTS`.
- **Redis:** plugins that use ioredis extend `RedisPlugin` and spread `setupRedisClient()` into `setConstants`: one global `RedisModule` (`src/database/redis`), injected with `@Inject(REDIS)`. Only the cache (node-redis) and BullMQ open their own connections.
- **Jobs:** use `@ScheduledJob(name, cron)` (`schedule/templates/scheduled-job.templates.ts`), which adds locks, Sentry and OpenTelemetry when they are on. Plugins with jobs of their own turn the schedule on through `hasGeneratedJobs`.
- **Logger:** one at a time, chosen in `metadata.logger` (`pino`, `winston`, `native`), not in `modules`; its plugin is `logger` and its options are in `moduleOptions.logger`. The three write the same `LogRecord` (`logger/templates/log-record.templates.ts`), so files (`log-routes.ts`), viewer and fields never depend on the library: check all three when changing it. `normalizeLogger` converts the old `pino` module.
- **Request context:** `cls` (on with any logger) gives lines their `requestId`, `userId` and `job`; code outside a request runs in `runAsJob(name, run)` (`src/modules/context/request-context.ts`). Plugins check `hasRequestContext`.
- **Validation:** one at a time, chosen in `metadata.validator` (`class-validator` default, `zod`, `valibot`, `arktype`; the last three need NestJS 12). Templates are always written with class-validator: with a Standard Schema library, the `validation` plugin (priority 1, after every other) turns each validated class into a schema of the same name, adds `{ schema }` to `@Body()`/`@Query()`/`@Param()` and swaps `ValidationPipe` (`core/standard-schema.ts`). A decorator it does not know fails the generation: add its rule there when a template uses a new one.
- **Architecture:** `metadata.architecture` (`feature` default in the API, `hexagonal`, `clean`). Templates always write modules flat in `src/modules/<name>`; the `architecture` plugin (priority 0, the last) moves each file by the role its name gives (`*.controller.ts`, `*.repository.ts`, `dto/`, `mails/`; tables in `core/architecture.ts`). Feature modules: folders by role inside modules of `MIN_FILES_FOR_LAYOUT` files or more. Hexagonal (`src/core/{domain,application}/<feature>`, `src/adapters/{inbound,outbound}/<feature>`) and Clean (`src/{domain,application,presentation,infrastructure}/<feature>`): layers at the top of `src`, `src/modules/<feature>` keeps only the Nest module (composition root), infrastructure modules and `src/database` go to `adapters/outbound` or `infrastructure`, `src/common` becomes `src/shared`; each `*.repository.ts` becomes a port (abstract class in the domain) and an adapter (`TypeOrmUsersRepository`) bound in the module (`core/architecture-ports.ts`). Imports, README `@/` paths, scripts and configs follow. Name new files with the Nest suffixes so they land in the right layer; the test helper sends no architecture, so plugin tests see flat paths.
- **Generated code:** what a tool generates (Prisma client, `nestjs-i18n` key types, the GraphQL schema) goes in `src/__generated__`, which the linters ignore.
- **Health:** runs late (priority 300) and checks every service the project has, except mail providers, whose outage should not restart the app.

**Tables** have a fixed schema whatever the options; after changing one, generate its migrations again with Drizzle Kit and `prisma migrate diff` into `src/assets/migrations/`, and edit the TypeORM one by hand.

**Minimum plugin structure:**
```typescript
@Plugin({ name: 'my-plugin', displayName: 'My Plugin', priority: 100 })
export class MyPlugin extends BasePlugin {
  async generate(ctx: GeneratorContext): Promise<PluginResult> { ... }
}
```

**Key `BasePlugin` APIs:**
- `createFile(name, path, content)` — add a generated file
- `addDependency(name, version)` / `addDevDependency(name, version)`
- `addPkg(name)` — auto-resolve version from `NPM_DEPENDENCIES` constants
- `addScript(name, command)` — add a `package.json` script
- `addDatabaseScript({ orm, action, command })` (`core/database-scripts.ts`) — a command of an ORM (`migrate`, `migration:generate`, `migration:revert`, `push`, `seed`, `studio`). The core plugin names it `db:<action>` with one ORM; with several, `db:<orm>:<action>`, and `db:migrate`/`db:seed` run every ORM. Never add database scripts with `addScript`; the README lists them in "Database" with the package manager's command
- `randomSecret(name)` (`core/env-secrets.ts`) — write it as a `.env` value for a random secret per project (the same name repeats the value); `.env.example` gets it blank
- `addBootstrapStep(step)` (`core/bootstrap-steps.ts`) — what the plugin runs in `main.ts`: an optional `src/bootstrap/<file>` with setup functions, the call, imports, `createOptions`, `beforeCreate`; ordered by `BOOTSTRAP_ORDER`. The core plugin writes `main.ts` and `src/bootstrap/` after all plugins run (never edit `main.ts` with `replaceInFile`)
- `addAsset(glob)` — copy non-TS files (relative to `src`) to `dist`; the core plugin writes them into `nest-cli.json` (never edit `nest-cli.json` with `replaceInFile`)
- `addDocker({ service, environment, dataFolders, runtimePackages, ... })` (`core/docker-contributions.ts`) — what the plugin needs from the containers; the docker plugin writes `docker/app/Dockerfile` (`APP_DOCKER_DIR`; its ignore file is `Dockerfile.dockerignore` beside it, and the build context stays the root; stages `deps`, `development`, `build`, `production`, with a BuildKit cache of the packages) and `docker-compose.yml` (`COMPOSE_FILE`) from every contribution after all plugins run, plus `docker-compose.dev.yml`, where the `app` service runs `start:dev` with `docker compose watch`, and the `docker:*` scripts (never edit them with `replaceInFile`). Files of other containers go in `docker/<service>` (`DOCKER_DIR`). Containers are hardened: non-root, read-only (`dataFolders` become volumes), no capabilities, limits, ports of auxiliary services on `127.0.0.1` only; a service gets the shared rules with `${COMPOSE_HARDENING}` (`<<: *service`, defined once as `x-service`)
- `addApiDocs({ builder, rules })` (`core/api-docs.ts`) — what the OpenAPI document cannot find out by itself: `DocumentBuilder` calls (auth schemes) and `@nestjs/swagger` decorators for every class or method that has another decorator (`{ on: "@Idempotent(", add: ["ApiHeader(...)"] }`). Ignored without Swagger. DTOs, validations, answers and JSDoc are read by the compiler plugin (`addCompilerPlugin`, in `nest-cli.json`), so response models are classes in `*.entity.ts`/`*.dto.ts`, never interfaces
- `addInstrumentation({ name, content })` (`core/instrumentation.ts`) — `src/instrumentation/<name>.ts`, loaded before NestJS with `node --import` by the start scripts and the Dockerfile. `core/start-scripts.ts` writes the node flags; without the `config` module it also makes the scripts load `.env`
- `addUsage({ title, text, code })` (`core/usage-notes.ts`) — how to use the module, in the "Modules" section of the README. The snippet must compile in the generated project as `src/modules/example/*.ts`; import with `@/` (ESM output rewrites it)
- `setState<T>(key, value)` / `getState<T>(key)` — share data between plugins
- `getOption<T>(name)` — the user's choice for an option declared in `@Plugin({ options })`, or its default
- `hasModule(name)` / `hasExtra(name)` — check user's selections
- `isFastify` / `isExpress` / `isNode` — adapter detection (`node` = `@nestjs/platform-node`, NestJS 12 only)
- `nestVersion` / `moduleFormat` / `isEsm` — selected NestJS major and output format
- `forNestVersion({ "11": a, "12": b })` — pick what differs between NestJS majors (templates, packages, options); every major must be listed, so adding one fails to compile until each variant is handled

**Plugin decorator options:** `name`, `displayName`, `description`, `version`, `priority` (higher runs earlier), `dependencies` (other plugin names; when both are cards of their own, list the pair in `moduleRequirements` of `apps/frontend/src/constants/modules.ts`, so the card stays disabled until the other is on), `conflicts`, `nestVersions` (NestJS majors the plugin supports; all when omitted), `nodeVersions` (same for Node.js), `options`.

**Module options:** declare the choices in `@Plugin({ options: { platforms: { multiple: true, values, default } } })` (`optional: true` lets a list be empty; `enablesPlugins` makes each choice turn on a plugin, as in the Necord extensions; `requires` limits a choice to Docker, platforms, Node.js versions (SQL Server needs 22+: its driver has no safe release for 20), other modules, loggers, or a value of another module's option, as in `locks.lockStore: typeorm` needing TypeORM on PostgreSQL). They arrive in `metadata.moduleOptions[plugin][option]`, are validated in `core/module-options.ts` (400 when invalid) and fall back to the default when absent. Mirror them in `apps/frontend/src/constants/module-options.ts` (the card opens a generic dialog) and add the labels to `Generator.ModuleOptions.options` in the locales. Labels are keyed by option name across modules, so a name means the same everywhere (`store` is the cache's; authentication uses `sessionStore`).

**Configuration of the generated project:** with the `config` module each plugin declares its environment variables with `addConfigNamespace({ name, validators, environment, config })` (`core/config-namespaces.ts`), which writes `src/config/<name>.config.ts`; `config.plugin.ts` joins them in `src/config/index.ts` after all plugins run. With the `toolkit` module on NestJS 12 the files import `defineConfig`/`defineEnv` from `@nedcloarbr/nestjs-toolkit`, otherwise from a generated `define-config.ts` (use `this.configSource`, never the import path directly).

**Frontend form:** what is being edited is kept in `localStorage` (`utils/draft.ts`), and share links carry the config in the URL fragment (`lib/share-link.ts`). Both, like uploaded files, go through `generatorFormSchema` before reaching the form. Module cards are built on `components/module/selectable-card.tsx`; a disabled card must say why in `disabledReasons`.

**NestJS versions (11 / 12):**
- `metadata.nestVersion` defaults to `"11"` and `moduleFormat` to `"cjs"` when absent (API backward compatibility); the frontend defaults to 12.
- Package versions resolve against the project's `{ nestVersion, nodeVersion }`: `npm-packages.ts` is the NestJS 11 baseline, then `NEST_VERSION_OVERRIDES` (only what differs on NestJS 12), then `NODE_VERSION_OVERRIDES` (`@types/node` follows the runtime; packages that dropped a runtime are capped there). The baseline holds the newest release that works with NestJS 11, so an old Node.js never holds back projects on a newer one. Always add packages via `addPkg`/`addDevPkg`.
- `fastify` is pinned to the exact version `@nestjs/platform-fastify` depends on; bump it only together with the platform package (two copies break the generated build).
- Catalog security: `node apps/backend/dist/scripts/audit-generator-packages.js` (after `yarn nx build backend`) resolves every catalog range per `{ nestVersion, nodeVersion }` and checks it against OSV; CI fails on fixable high/critical findings (`.github/workflows/generator-packages.yml`). The weekly run keeps the `generator-packages` issue in sync with pending updates (newest NestJS major only); packages held back on purpose go in `VERSION_CAPS` (`version-overrides.ts`) with the reason.
- Vulnerable versions that other packages pin are fixed with `TRANSITIVE_OVERRIDES` (`transitive-overrides.ts`), only within the same major (the exception is a peer range the parent stopped updating, as `@fastify/static` in `@nestjs/serve-static` 5); they become `overrides` (npm), `resolutions` (yarn) or `pnpm-workspace.yaml` entries. Remove an entry once its parent accepts the fixed version.
- Linter/formatter options: `biome` (Biome 2.6 + `@nedcloarbr/biome-config` 2.3), `eslint-prettier`, `oxlint-prettier` (the `nest new` v12 default). Prettier-based projects are formatted with Biome's Prettier-compatible style (`assets/biome.prettier.json`) before zipping. The backend runs Biome in production, so `@biomejs/biome` and `@nedcloarbr/biome-config` are dependencies of `apps/backend/package.json`: keep them in step with the root.
- Invalid combinations (ESM on 11, Jest on 12 with ESM or Node < 24, `node` platform on 11, GraphQL on `node`) are rejected in `core/compatibility.ts` with 400; keep `apps/frontend/src/constants/nest-versions.ts` in sync.
- ESM output: templates stay CommonJS-style; `core/esm-transformer.ts` rewrites relative/`@/` imports to relative `.js` paths and `__dirname` to `import.meta.dirname`.

**Inject other plugins:** `@InjectPlugin("plugin-name")` in the constructor — the container resolves order automatically.

**File updates** (returned in `PluginResult.fileUpdates`) run after all plugins complete. Actions: `replace`, `append`, `prepend`, `insert-after`, `insert-before`.

**AppModule injection:** `setConstants({ import, from })` (or an array of them) — `from` is the project path of the module without extension (`src/modules/mail/mail.module`), or `package` for a module straight from a dependency (`{ import: "CqrsModule", package: "@nestjs/cqrs", importArray: "CqrsModule.forRoot()" }`); `importArray` is the entry when it is not the bare class, `importIn` another target than `src/app/app.module.ts`, `uses` other names it imports (`{ name: "cacheOptions", from: "src/config/cache.options" }`). The executor adds the relative import and the entry with `ts-morph`; there is no modules barrel.

**Cross-plugin state:** `ctx.state` is the only supported mechanism for sharing data between plugins at runtime.

## Runtime & module format

- Node.js 24 (`.nvmrc`), NestJS 12, TypeScript 6; the whole monorepo is ESM (`"type": "module"`), CommonJS configs use `.cjs`
- Backend builds with `tsc` (`@nx/js:tsc`, output mirrors `src` in `apps/backend/dist`)
- Tests: Vitest only (no Jest anywhere in the tooling); backend uses `unplugin-swc` for decorator metadata, frontend uses jsdom + `@vitejs/plugin-react`
- `apps/frontend/package.json` is `"type": "commonjs"` only because Next's standalone `server.js` is CommonJS; `biome.json` enables the react/next domains explicitly for the frontend
- Backend imports are relative with explicit `.js` / `/index.js` (no path aliases at runtime)
- Use `APP_ROOT` / `GENERATED_ROOT` from `constants/paths.ts` instead of `__dirname`; generated projects are written to the OS temp dir

## Code style

- Biome is the sole linter/formatter — do not add ESLint or Prettier config
- Frontend: Tailwind classes must be sorted (`useSortedClasses: error`); `dangerouslySetInnerHTML` is blocked
- Frontend identity: follow the design system below (tokens, layout, patterns of chosen items, dialogs, toasts, shortcuts and icons); update it when a new pattern appears
- Backend: `unsafeParameterDecoratorsEnabled: true` is intentional for NestJS decorators
- Prefer `yarn nx <target>` over raw `npx` commands to preserve Nx cache

## Commits & branching

- Conventional Commits enforced by Husky: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`, `perf:`, `ci:`, `build:`, `types:`, `revert:`
- Branch from `master`: `feature/<short-description>` or `fix/<short-description>`
- Regular merge commits (not squash)

## Design system

@docs/DESIGN_SYSTEM.md
