import type { ExtraNames, ModuleNames, ModuleTemplate, Template } from "../../../../types/index.js";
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
import type { ModuleFormat, NestVersion, NestVersionVariants, NodeVersion } from "../../../constants/nest-versions.js";
import {
	type DevNpmPackageKey,
	type NpmPackageKey,
	type PackageTarget,
	resolveDevPackage,
	resolvePackage
} from "../../../constants/packages/index.js";
import type { MainType } from "../../../constants/platforms.js";
import { getModuleFormat, getNestVersion } from "./compatibility.js";
import {
	CONFIG_NAMESPACES_STATE,
	type ConfigNamespace,
	configNamespaceTemplate,
	LOCAL_CONFIG_SOURCE,
	TOOLKIT_CONFIG_SOURCE
} from "./config-namespaces.js";
import { DOCKER_CONTRIBUTIONS_STATE, type DockerContribution } from "./docker-contributions.js";

export const NEST_CLI_ASSETS_STATE = "nest-cli:assets";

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
	private _constants?: PluginConstants;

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
	 * Module the config files import `defineConfig` from. Only the toolkit releases for NestJS 12 have it.
	 */
	protected get configSource(): string {
		const toolkitSource = this.forNestVersion({ "11": LOCAL_CONFIG_SOURCE, "12": TOOLKIT_CONFIG_SOURCE });
		return this.hasModule("toolkit") ? toolkitSource : LOCAL_CONFIG_SOURCE;
	}

	/**
	 * Set module constants for integration
	 */
	protected setConstants(constants: PluginConstants): void {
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

	/**
	 * Resolve a Template (static or dynamic) to a StaticTemplate
	 */
	private resolveTemplate(template: Template): { name: string; path: string; content: string } {
		if (typeof template === "function") {
			return template(this.mainType);
		}
		return template;
	}

	/**
	 * Generate files from an existing ModuleTemplate
	 * This integrates with the existing template system
	 */
	protected generateFromModuleTemplate(moduleTemplate: ModuleTemplate): void {
		for (const t of moduleTemplate.templates) {
			const resolved = this.resolveTemplate(t);
			this.createFile(resolved.name, resolved.path, resolved.content);
		}

		if (moduleTemplate.filesToUpdate) {
			for (const update of moduleTemplate.filesToUpdate) {
				for (const t of update.templates) {
					this.replaceInFile(update.path, update.name, t.replacer, t.content);
				}
			}
		}

		if (moduleTemplate.mainTemplates) {
			for (const t of moduleTemplate.mainTemplates) {
				this.replaceInFile("src", "main.ts", t.replacer, t.content);
			}
		}

		if (moduleTemplate.packages) {
			this.addDependencies(moduleTemplate.packages);
		}

		if (moduleTemplate.scripts) {
			for (const script of moduleTemplate.scripts) {
				this.addScript(script.name, script.command);
			}
		}

		if (moduleTemplate.constants) {
			this.setConstants(moduleTemplate.constants);
		}
	}
}
