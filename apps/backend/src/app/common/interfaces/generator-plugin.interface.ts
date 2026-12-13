import type { GeneratorContext } from "./generator-context.interface.js";

/**
 * Result returned by a plugin's generate method
 */
export interface PluginResult {
	files: GeneratedFile[];
	packages: PackageDependency[];
	scripts: Script[];
	fileUpdates: FileUpdate[];
	/** One module to inject, or several */
	constants?: PluginConstants | PluginConstants[];
}

export interface GeneratedFile {
	name: string;
	path: string;
	content: string;
}

export interface PackageDependency {
	name: string;
	version: string;
	dev: boolean;
}

export interface Script {
	name: string;
	command: string;
}

export interface FileUpdate {
	filePath: string;
	fileName: string;
	action: "replace" | "append" | "prepend" | "insert-after" | "insert-before";
	searchPattern?: string | RegExp;
	content: string;
}

/** A module the executor adds to the `imports` of another one, AppModule by default */
export interface PluginConstants {
	/** Class imported */
	import?: string;
	/** File that declares it, from the project root without the extension: `src/modules/mail/mail.module` */
	from?: string;
	/** Package that exports it, when the module comes straight from a dependency: `@nestjs/cqrs` */
	package?: string;
	/** Entry of `imports`, when it is not the bare class (`X.forRoot()`) */
	importArray?: string;
	/** File whose `@Module()` receives it */
	importIn?: string;
	/** Other names `importArray` uses, such as its options: `{ name: "i18nOptions", from: "src/config/i18n.options" }` */
	uses?: { name: string; from: string }[];
}

/**
 * Interface that all generator plugins must implement
 * Similar to NestJS module/provider pattern
 */
export interface IGeneratorPlugin {
	/**
	 * Called when the plugin is initialized
	 * Use for setup logic
	 */
	onModuleInit?(): Promise<void> | void;

	/**
	 * Called before the plugin generates files
	 * Use for validation or preparation
	 */
	beforeGenerate?(ctx: GeneratorContext): Promise<void> | void;

	/**
	 * Main generation method
	 * Returns all files, packages, and updates this plugin needs
	 */
	generate(ctx: GeneratorContext): Promise<PluginResult> | PluginResult;

	/**
	 * Called after all plugins have generated
	 * Use for cleanup or final modifications
	 */
	afterGenerate?(ctx: GeneratorContext): Promise<void> | void;

	/**
	 * Check if this plugin should be enabled based on context
	 */
	shouldActivate?(ctx: GeneratorContext): boolean;
}

/**
 * Type for plugin class constructor
 */
export type PluginConstructor = new (...args: unknown[]) => IGeneratorPlugin;
