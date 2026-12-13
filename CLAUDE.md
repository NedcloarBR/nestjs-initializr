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

**Selectable modules** are listed in `MODULE_NAMES` (`apps/backend/src/app/constants/modules.ts`); unknown names are rejected with 400, and the frontend `name` in `constants/modules.ts` must match the plugin name.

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
- `randomSecret(name)` (`core/env-secrets.ts`) — write it as a `.env` value for a random secret per project (the same name repeats the value); `.env.example` gets it blank
- `addAsset(glob)` — copy non-TS files (relative to `src`) to `dist`; the core plugin writes them into `nest-cli.json` (never edit `nest-cli.json` with `replaceInFile`)
- `addDocker({ service, environment, dataFolders, runtimePackages, ... })` (`core/docker-contributions.ts`) — what the plugin needs from the containers; the docker plugin writes `Dockerfile` and `docker-compose.yml` from every contribution after all plugins run (never edit them with `replaceInFile`). Containers are hardened: non-root, read-only (`dataFolders` become volumes), no capabilities, limits, ports of auxiliary services on `127.0.0.1` only
- `setState<T>(key, value)` / `getState<T>(key)` — share data between plugins
- `getOption<T>(name)` — the user's choice for an option declared in `@Plugin({ options })`, or its default
- `hasModule(name)` / `hasExtra(name)` — check user's selections
- `isFastify` / `isExpress` / `isNode` — adapter detection (`node` = `@nestjs/platform-node`, NestJS 12 only)
- `nestVersion` / `moduleFormat` / `isEsm` — selected NestJS major and output format
- `forNestVersion({ "11": a, "12": b })` — pick what differs between NestJS majors (templates, packages, options); every major must be listed, so adding one fails to compile until each variant is handled

**Plugin decorator options:** `name`, `displayName`, `description`, `version`, `priority` (higher runs earlier), `dependencies` (other plugin names), `conflicts`, `nestVersions` (NestJS majors the plugin supports; all when omitted), `nodeVersions` (same for Node.js), `options`.

**Module options:** declare the choices in `@Plugin({ options: { platforms: { multiple: true, values, default } } })` (`optional: true` lets a list be empty; `enablesPlugins` makes each choice turn on a plugin, as in the Necord extensions; `requires` limits a choice to Docker or to platforms). They arrive in `metadata.moduleOptions[plugin][option]`, are validated in `core/module-options.ts` (400 when invalid) and fall back to the default when absent. Mirror them in `apps/frontend/src/constants/module-options.ts` (the card opens a generic dialog) and add the labels to `Generator.ModuleOptions.options` in the locales.

**Configuration of the generated project:** with the `config` module each plugin declares its environment variables with `addConfigNamespace({ name, validators, environment, config })` (`core/config-namespaces.ts`), which writes `src/config/<name>.config.ts`; `config.plugin.ts` joins them in `src/config/index.ts` after all plugins run. With the `toolkit` module on NestJS 12 the files import `defineConfig`/`defineEnv` from `@nedcloarbr/nestjs-toolkit`, otherwise from a generated `define-config.ts` (use `this.configSource`, never the import path directly).

**Frontend form:** what is being edited is kept in `localStorage` (`utils/draft.ts`), and share links carry the config in the URL fragment (`lib/share-link.ts`). Both, like uploaded files, go through `generatorFormSchema` before reaching the form. Module cards are built on `components/module/selectable-card.tsx`; a disabled card must say why in `disabledReasons`.

**NestJS versions (11 / 12):**
- `metadata.nestVersion` defaults to `"11"` and `moduleFormat` to `"cjs"` when absent (API backward compatibility); the frontend defaults to 12.
- Package versions resolve against the project's `{ nestVersion, nodeVersion }`: `npm-packages.ts` is the NestJS 11 baseline, then `NEST_VERSION_OVERRIDES` (NestJS 12 tracks the newest release that still runs on Node 20.19/22.12/24), then `NODE_VERSION_OVERRIDES` (`@types/node` follows the runtime; packages that dropped a runtime are capped there). Always add packages via `addPkg`/`addDevPkg`.
- `fastify` is pinned to the exact version `@nestjs/platform-fastify` depends on; bump it only together with the platform package (two copies break the generated build).
- Catalog security: `node apps/backend/dist/scripts/audit-generator-packages.js` (after `yarn nx build backend`) resolves every catalog range per `{ nestVersion, nodeVersion }` and checks it against OSV; CI fails on fixable high/critical findings (`.github/workflows/generator-packages.yml`). The weekly run keeps the `generator-packages` issue in sync with pending updates (newest NestJS major only); packages held back on purpose go in `VERSION_CAPS` (`version-overrides.ts`) with the reason.
- Vulnerable versions that other packages pin are fixed with `TRANSITIVE_OVERRIDES` (`transitive-overrides.ts`), only within the same major; they become `overrides` (npm), `resolutions` (yarn) or `pnpm-workspace.yaml` entries. Remove an entry once its parent accepts the fixed version.
- Linter/formatter options: `biome` (Biome 2.5 + `@nedcloarbr/biome-config` 2.2), `eslint-prettier`, `oxlint-prettier` (the `nest new` v12 default). Prettier-based projects are formatted with Biome's Prettier-compatible style before zipping.
- Invalid combinations (ESM on 11, Jest on 12 with ESM or Node < 24, `node` platform on 11, GraphQL on `node`) are rejected in `core/compatibility.ts` with 400; keep `apps/frontend/src/constants/nest-versions.ts` in sync.
- ESM output: templates stay CommonJS-style; `core/esm-transformer.ts` rewrites relative/`@/` imports to relative `.js` paths and `__dirname` to `import.meta.dirname`.

**Inject other plugins:** `@InjectPlugin("plugin-name")` in the constructor — the container resolves order automatically.

**File updates** (returned in `PluginResult.fileUpdates`) run after all plugins complete. Actions: `replace`, `append`, `prepend`, `insert-after`, `insert-before`.

**AppModule injection:** Set `constants.import`, `constants.importArray`, `constants.importIn` in `PluginResult` — the executor uses `ts-morph` to inject these into `AppModule`'s AST.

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
- Backend: `unsafeParameterDecoratorsEnabled: true` is intentional for NestJS decorators
- Prefer `yarn nx <target>` over raw `npx` commands to preserve Nx cache

## Commits & branching

- Conventional Commits enforced by Husky: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`, `perf:`, `ci:`, `build:`, `types:`, `revert:`
- Branch from `master`: `feature/<short-description>` or `fix/<short-description>`
- Regular merge commits (not squash)
