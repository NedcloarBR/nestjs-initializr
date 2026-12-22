import type { ExtraNames, ModuleNames } from "../../../../types/index.js";
import { getPluginMetadata } from "../../../common/decorators/index.js";
import type {
	FileUpdate,
	GeneratedFile,
	GeneratorContext,
	IGeneratorPlugin,
	PackageDependency,
	PluginConstants,
	PluginResult,
	Script
} from "../../../common/interfaces/index.js";
import type { LinterFormatter } from "../../../constants/linter-formatters.js";
import type { LoggerLibrary } from "../../../constants/loggers.js";
import type { ModuleFormat, NestVersion, NestVersionVariants, NodeVersion } from "../../../constants/nest-versions.js";
import {
	type DevNpmPackageKey,
	type NpmPackageKey,
	type PackageTarget,
	resolveDevPackage,
	resolvePackage
} from "../../../constants/packages/index.js";
import type { MainType } from "../../../constants/platforms.js";
import { DEFAULT_VALIDATOR, type Validator } from "../../../constants/validators.js";
import { API_DOCS_STATE, type ApiDocsContribution } from "./api-docs.js";
import { BOOTSTRAP_STEPS_STATE, type BootstrapStep } from "./bootstrap-steps.js";
import { getModuleFormat, getNestVersion } from "./compatibility.js";
import {
	CONFIG_NAMESPACES_STATE,
	type ConfigNamespace,
	configNamespaceTemplate,
	LOCAL_CONFIG_SOURCE,
	TOOLKIT_CONFIG_SOURCE
} from "./config-namespaces.js";
import { DATABASE_SCRIPTS_STATE, type DatabaseScript } from "./database-scripts.js";
import { DOCKER_CONTRIBUTIONS_STATE, type DockerContribution } from "./docker-contributions.js";
import { INSTRUMENTATIONS_STATE, type Instrumentation } from "./instrumentation.js";
import { ASSETS_GLOB, assetsPathTemplate } from "./project-layout.js";
import { USAGE_NOTES_STATE, type UsageNote } from "./usage-notes.js";

const ENV_KEYS_STATE = "env:keys";
const ONCE_STATE = "once";

export const NEST_CLI_ASSETS_STATE = "nest-cli:assets";
export const NEST_CLI_PLUGINS_STATE = "nest-cli:plugins";

/**
 * Abstract base class for generator plugins
 * Provides utility methods for common operations
 *
 * Similar to how NestJS services extend base classes
 */
export abstract class BasePlugin implements IGeneratorPlugin {
	protected ctx!: GeneratorContext;

	private _files: GeneratedFile[] = [];
	private _packages: PackageDependency[] = [];
	private _scripts: Script[] = [];
	private _fileUpdates: FileUpdate[] = [];
	private _constants?: PluginConstants | PluginConstants[];

	/**
	 * Called when the plugin is initialized
	 * Override this to add setup logic
	 */
	public onModuleInit?(): Promise<void> | void;

	/**
	 * Check if this plugin should be enabled based on context
	 * Override this to control activation
	 * Return true to always activate, false to never activate
	 */
	public shouldActivate?(_ctx: GeneratorContext): boolean;

	/**
	 * Called before the plugin generates files
	 * Override this for validation or preparation
	 */
	protected onBeforeGenerate?(): Promise<void> | void;

	/**
	 * Called after all plugins have generated
	 * Override this for cleanup or final modifications
	 */
	protected onAfterGenerate?(): Promise<void> | void;

	/**
	 * Implement this method to define your generation logic
	 */
	protected abstract onGenerate(): Promise<void> | void;

	/**
	 * Hook called before generation - delegates to onBeforeGenerate
	 */
	public async beforeGenerate(ctx: GeneratorContext): Promise<void> {
		this.ctx = ctx;
		await this.onBeforeGenerate?.();
	}

	/**
	 * Hook called after generation - delegates to onAfterGenerate
	 */
	public async afterGenerate(_ctx: GeneratorContext): Promise<void> {
		await this.onAfterGenerate?.();
	}

	/**
	 * Main generate method - sets up context and delegates to onGenerate
	 */
	public async generate(ctx: GeneratorContext): Promise<PluginResult> {
		this.ctx = ctx;
		this.reset();

		await this.onGenerate();

		return {
			files: this._files,
			packages: this._packages,
			scripts: this._scripts,
			fileUpdates: this._fileUpdates,
			constants: this._constants
		};
	}

	/**
	 * Reset collections for a fresh generation
	 */
	private reset(): void {
		this._files = [];
		this._packages = [];
		this._scripts = [];
		this._fileUpdates = [];
		this._constants = undefined;
	}

	/**
	 * Add a file to be generated
	 */
	protected createFile(name: string, path: string, content: string): void {
		this._files.push({ name, path, content: content.trim() });
	}

	/**
	 * Update an existing file
	 */
	protected updateFile(
		filePath: string,
		fileName: string,
		action: FileUpdate["action"],
		content: string,
		searchPattern?: string | RegExp
	): void {
		this._fileUpdates.push({
			filePath,
			fileName,
			action,
			content,
			searchPattern
		});
	}

	/**
	 * Append content to a file
	 */
	protected appendToFile(filePath: string, fileName: string, content: string): void {
		this.updateFile(filePath, fileName, "append", content);
	}

	/**
	 * Append `KEY=value` lines to .env, skipping the keys another plugin already wrote: plugins that share a
	 * container (a database server, Redis) declare the same variables
	 */
	protected appendEnv(lines: readonly string[], comment?: string): void {
		const written = this.getState<string[]>(ENV_KEYS_STATE) ?? [];
		const fresh = lines.filter((line) => !written.includes(line.slice(0, line.indexOf("="))));
		if (fresh.length === 0) return;
		this.setState(ENV_KEYS_STATE, [...written, ...fresh.map((line) => line.slice(0, line.indexOf("=")))]);
		this.appendToFile("", ".env", `\n${comment ? `# ${comment}\n` : ""}${fresh.join("\n")}`);
	}

	/** Runs `write` once per project for each key, for files more than one plugin would add */
	protected once(key: string, write: () => void): void {
		const done = this.getState<string[]>(ONCE_STATE) ?? [];
		if (done.includes(key)) return;
		this.setState(ONCE_STATE, [...done, key]);
		write();
	}

	/**
	 * Replace content in a file
	 */
	protected replaceInFile(filePath: string, fileName: string, search: string | RegExp, content: string): void {
		this.updateFile(filePath, fileName, "replace", content, search);
	}

	/**
	 * Add a package dependency
	 */
	protected addDependency(name: string, version: string, dev = false): void {
		this._packages.push({ name, version, dev });
	}

	/**
	 * Add a dev dependency
	 */
	protected addDevDependency(name: string, version: string): void {
		this._packages.push({ name, version, dev: true });
	}

	/**
	 * Add a dependency by name (version resolved from NPM_DEPENDENCIES for the selected NestJS version)
	 */
	protected addPkg(name: NpmPackageKey): void {
		this._packages.push(resolvePackage(name, this.packageTarget));
	}

	/**
	 * Add a dev dependency by name (version resolved from DEV_NPM_DEPENDENCIES for the selected NestJS version)
	 */
	protected addDevPkg(name: DevNpmPackageKey): void {
		this._packages.push(resolveDevPackage(name, this.packageTarget));
	}

	/**
	 * Add multiple dependencies
	 */
	protected addDependencies(packages: Array<{ name: string; version: string; dev?: boolean }>): void {
		for (const pkg of packages) {
			this._packages.push({
				name: pkg.name,
				version: pkg.version,
				dev: pkg.dev ?? false
			});
		}
	}

	/**
	 * Add an npm script
	 */
	protected addScript(name: string, command: string): void {
		this._scripts.push({ name, command });
	}

	/** Files of `ASSETS_DIR` are copied to the build, and `ASSETS_DIR` of src/common/assets.ts points at them */
	protected useAssets(): void {
		this.createFile(assetsPathTemplate.name, assetsPathTemplate.path, assetsPathTemplate.content);
		this.addAsset(ASSETS_GLOB);
	}

	/**
	 * Register a glob (relative to sourceRoot) that `nest build` must copy to dist.
	 * The core plugin writes the collected globs into nest-cli.json after all plugins ran.
	 */
	protected addAsset(include: string): void {
		const assets = this.getState<string[]>(NEST_CLI_ASSETS_STATE) ?? [];
		if (!assets.includes(include)) {
			this.setState(NEST_CLI_ASSETS_STATE, [...assets, include]);
		}
	}

	/**
	 * Add `src/config/<name>.config.ts` to a project that has the config module: the variables are validated at startup
	 * and read with `@Inject(<name>Config.KEY)`. The config plugin registers every namespace in `src/config/index.ts`.
	 */
	protected addConfigNamespace(namespace: ConfigNamespace): void {
		const { name, path, content } = configNamespaceTemplate(namespace, this.configSource);
		this.createFile(name, path, content);
		this.setState(CONFIG_NAMESPACES_STATE, [
			...(this.getState<string[]>(CONFIG_NAMESPACES_STATE) ?? []),
			namespace.name
		]);
	}

	/**
	 * Declare what this plugin needs from the containers of the project: services, volumes, packages, variables.
	 * The docker plugin writes Dockerfile and docker-compose.yml with them after all plugins ran; without it they are ignored.
	 */
	protected addDocker(contribution: DockerContribution): void {
		this.setState(DOCKER_CONTRIBUTIONS_STATE, [
			...(this.getState<DockerContribution[]>(DOCKER_CONTRIBUTIONS_STATE) ?? []),
			contribution
		]);
	}

	/**
	 * Run something in main.ts: core writes main.ts, `src/bootstrap/<file>` and its index after all plugins ran.
	 * Never edit main.ts with `replaceInFile`. The same call twice runs once
	 */
	protected addBootstrapStep(step: BootstrapStep): void {
		const steps = this.getState<BootstrapStep[]>(BOOTSTRAP_STEPS_STATE) ?? [];
		if (step.call && steps.some((existing) => existing.call === step.call)) return;
		this.setState(BOOTSTRAP_STEPS_STATE, [...steps, step]);
	}

	/** Tell the OpenAPI document what it cannot find out by itself: how to authenticate, headers. Ignored without Swagger */
	protected addApiDocs(contribution: ApiDocsContribution): void {
		this.setState(API_DOCS_STATE, [...(this.getState<ApiDocsContribution[]>(API_DOCS_STATE) ?? []), contribution]);
	}

	/**
	 * A command of an ORM. The core plugin names it `db:<action>`, or `db:<orm>:<action>` with `db:migrate` and `db:seed`
	 * running every ORM when the project has more than one. Never add database scripts with `addScript`
	 */
	protected addDatabaseScript(script: DatabaseScript): void {
		this.setState(DATABASE_SCRIPTS_STATE, [...(this.getState<DatabaseScript[]>(DATABASE_SCRIPTS_STATE) ?? []), script]);
	}

	/** Explain in the README how to use a module that comes only configured: a short text and, usually, a snippet */
	protected addUsage(note: UsageNote): void {
		this.setState(USAGE_NOTES_STATE, [...(this.getState<UsageNote[]>(USAGE_NOTES_STATE) ?? []), note]);
	}

	/** Add a plugin of the TypeScript compiler to nest-cli.json, such as the one of @nestjs/swagger */
	protected addCompilerPlugin(name: string, options: Record<string, unknown>): void {
		this.setState(NEST_CLI_PLUGINS_STATE, [
			...(this.getState<object[]>(NEST_CLI_PLUGINS_STATE) ?? []),
			{ name, options }
		]);
	}

	/**
	 * Load `src/instrumentation/<name>.ts` before NestJS, as SDKs that patch libraries need. The core plugin writes the
	 * folder and adds `--import` to the start scripts, and the docker plugin to the Dockerfile
	 */
	protected addInstrumentation(instrumentation: Instrumentation): void {
		this.setState(INSTRUMENTATIONS_STATE, [
			...(this.getState<Instrumentation[]>(INSTRUMENTATIONS_STATE) ?? []),
			instrumentation
		]);
	}

	/**
	 * Module the config files import `defineConfig` from. Only the toolkit releases for NestJS 12 have it.
	 */
	protected get configSource(): string {
		const toolkitSource = this.forNestVersion({ "11": LOCAL_CONFIG_SOURCE, "12": TOOLKIT_CONFIG_SOURCE });
		return this.hasModule("toolkit") ? toolkitSource : LOCAL_CONFIG_SOURCE;
	}

	/** Modules this plugin adds to AppModule (or to `importIn`), in the order given */
	protected setConstants(constants: PluginConstants | PluginConstants[]): void {
		this._constants = constants;
	}

	/**
	 * Check if a module is enabled
	 */
	protected hasModule(name: ModuleNames): boolean {
		return this.ctx.metadata.modules?.includes(name) ?? false;
	}

	/**
	 * Get the user's choice for an option declared in this plugin's `@Plugin({ options })`, or its default.
	 * Values are validated before generation, so `T` is the option's value type (a list when it is `multiple`).
	 */
	protected getOption<T extends string | readonly string[]>(name: string): T {
		const metadata = getPluginMetadata(this.constructor);
		const option = metadata?.options?.[name];
		if (!(metadata && option)) throw new Error(`${this.constructor.name} declares no option "${name}"`);
		return (this.ctx.metadata.moduleOptions?.[metadata.name]?.[name] ?? option.default) as T;
	}

	/**
	 * Check if an extra is enabled
	 */
	protected hasExtra(name: ExtraNames): boolean {
		return this.ctx.metadata.extras?.includes(name) ?? false;
	}

	/**
	 * Check if config module is enabled
	 */
	protected get withConfig(): boolean {
		return this.hasModule("config");
	}

	/**
	 * Get the main type (fastify, express or node)
	 */
	protected get mainType(): MainType {
		return this.ctx.metadata.mainType;
	}

	/**
	 * Check if using Fastify
	 */
	protected get isFastify(): boolean {
		return this.mainType === "fastify";
	}

	/**
	 * Check if using Express
	 */
	protected get isExpress(): boolean {
		return this.mainType === "express";
	}

	/**
	 * Check if using the native node:http adapter (@nestjs/platform-node)
	 */
	protected get isNode(): boolean {
		return this.mainType === "node";
	}

	/**
	 * Get the selected NestJS major version
	 */
	protected get nestVersion(): NestVersion {
		return getNestVersion(this.ctx.metadata);
	}

	/**
	 * Picks what differs between NestJS majors (templates, packages, options).
	 * Every supported major must be listed, so adding one is a compile error until each variant is handled.
	 *
	 * @example
	 * const templates = this.forNestVersion({ "11": legacyTemplates, "12": templates });
	 */
	protected forNestVersion<T>(variants: NestVersionVariants<T>): T {
		return variants[this.nestVersion];
	}

	/**
	 * NestJS major and Node.js version that package versions are resolved against
	 */
	protected get packageTarget(): PackageTarget {
		return { nestVersion: this.nestVersion, nodeVersion: this.nodeVersion };
	}

	/**
	 * Get the module format of the generated project
	 */
	protected get moduleFormat(): ModuleFormat {
		return getModuleFormat(this.ctx.metadata);
	}

	/**
	 * Check if the generated project is ESM
	 */
	protected get isEsm(): boolean {
		return this.moduleFormat === "esm";
	}

	/**
	 * Get the package manager
	 */
	protected get packageManager(): "npm" | "yarn" | "pnpm" {
		return this.ctx.metadata.packageManager;
	}

	/**
	 * Get project name from packageJson
	 */
	protected get projectName(): string {
		return this.ctx.metadata.packageJson.name;
	}

	/**
	 * Get project description from packageJson
	 */
	protected get projectDescription(): string {
		return this.ctx.metadata.packageJson.description ?? "";
	}

	/**
	 * Get node version from packageJson
	 */
	protected get nodeVersion(): NodeVersion {
		return this.ctx.metadata.packageJson.nodeVersion;
	}

	/**
	 * Get the linter/formatter
	 */
	protected get linterFormatter(): LinterFormatter | undefined {
		return this.ctx.metadata.linterFormatter;
	}

	/**
	 * Get the logger, undefined for the plain one of NestJS
	 */
	protected get loggerLibrary(): LoggerLibrary | undefined {
		return this.ctx.metadata.logger;
	}

	/**
	 * Check if the request context is there: every logger turns it on
	 */
	/** What validates request data and environment variables; templates are written for class-validator (see plugins/validation) */
	protected get validator(): Validator {
		return this.ctx.metadata.validator ?? DEFAULT_VALIDATOR;
	}

	protected get hasRequestContext(): boolean {
		return this.hasModule("cls") || Boolean(this.loggerLibrary);
	}

	/**
	 * Get the test runner
	 */
	protected get testRunner(): "jest" | "vitest" | undefined {
		return this.ctx.metadata.testRunner;
	}

	/**
	 * Check if docker is enabled
	 */
	protected get withDocker(): boolean {
		return this.ctx.metadata.docker ?? false;
	}

	/**
	 * Set a value in the shared state
	 */
	protected setState<T>(key: string, value: T): void {
		this.ctx.state.set(key, value);
	}

	/**
	 * Get a value from the shared state
	 */
	protected getState<T>(key: string): T | undefined {
		return this.ctx.state.get(key) as T | undefined;
	}

	/**
	 * Check if a state key exists
	 */
	protected hasState(key: string): boolean {
		return this.ctx.state.has(key);
	}
}
