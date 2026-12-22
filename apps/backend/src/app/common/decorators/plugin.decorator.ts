import "reflect-metadata";
import type { LOGGER_PLUGIN, LoggerLibrary } from "../../constants/loggers.js";
import type { ModuleName } from "../../constants/modules.js";
import type { NestVersion, NodeVersion } from "../../constants/nest-versions.js";
import type { MainType } from "../../constants/platforms.js";
import type { PluginConstructor } from "../interfaces/index.js";

export const PLUGIN_METADATA = Symbol("PLUGIN_METADATA");

/** What a project needs to use a choice */
export interface ChoiceRequirements {
	docker?: true;
	platforms?: readonly MainType[];
	nodeVersions?: readonly NodeVersion[];
	/** At least one of these modules */
	modules?: readonly ModuleName[];
	loggers?: readonly LoggerLibrary[];
	/** One of these values in an option of a module (selected, or its default) */
	option?: { module: ModuleName | typeof LOGGER_PLUGIN; name: string; values: readonly string[] };
}

/** A choice the user makes when selecting the module, sent in `moduleOptions` */
export type ModuleOption = {
	/** Requirements of the choices that do not work on every project */
	requires?: Record<string, ChoiceRequirements>;
} & (
	| {
			multiple: true;
			optional?: boolean;
			/** Each choice turns on the plugin named `<module>-<choice>`, or `<prefix><choice>` */
			enablesPlugins?: boolean | { prefix: string };
			values: readonly string[];
			default: readonly string[];
	  }
	| { multiple?: false; values: readonly string[]; default: string }
);

export interface PluginOptions {
	name: string;
	displayName: string;
	description?: string;
	version?: string;
	dependencies?: string[];
	conflicts?: string[];
	priority?: number;
	/** NestJS majors this plugin can generate code for (all versions when omitted) */
	nestVersions?: NestVersion[];
	/** Node.js versions the generated code runs on (all versions when omitted) */
	nodeVersions?: NodeVersion[];
	/** Choices the user can make for this module, read with `getOption()` */
	options?: Record<string, ModuleOption>;
}

/**
 * Global registry of all plugins decorated with @Plugin
 * Plugins are automatically registered when their module is imported
 */
class PluginRegistry {
	private static instance: PluginRegistry;
	private readonly plugins = new Map<string, PluginConstructor>();

	private constructor() {}

	static getInstance(): PluginRegistry {
		if (!PluginRegistry.instance) {
			PluginRegistry.instance = new PluginRegistry();
		}
		return PluginRegistry.instance;
	}

	register(name: string, plugin: PluginConstructor): void {
		if (this.plugins.has(name)) {
			console.warn(`Plugin "${name}" is already registered. Skipping duplicate.`);
			return;
		}
		this.plugins.set(name, plugin);
	}

	get(name: string): PluginConstructor | undefined {
		return this.plugins.get(name);
	}

	getAll(): PluginConstructor[] {
		return Array.from(this.plugins.values());
	}

	has(name: string): boolean {
		return this.plugins.has(name);
	}

	get size(): number {
		return this.plugins.size;
	}

	clear(): void {
		this.plugins.clear();
	}
}

/** Global plugin registry instance */
export const pluginRegistry = PluginRegistry.getInstance();

/**
 * Decorator to mark a class as a Generator Plugin
 * Automatically registers the plugin in the global registry
 *
 * @example
 * ```typescript
 * @Plugin({
 *   name: "config",
 *   displayName: "Config Module",
 *   dependencies: [],
 * })
 * export class ConfigPlugin extends BasePlugin {
 *   // ...
 * }
 * ```
 */
export function Plugin(options: PluginOptions): ClassDecorator {
	return (target: object) => {
		Reflect.defineMetadata(PLUGIN_METADATA, options, target);

		pluginRegistry.register(options.name, target as PluginConstructor);
	};
}

/**
 * Get plugin metadata from a decorated class
 */
export function getPluginMetadata(target: object): PluginOptions | undefined {
	return Reflect.getMetadata(PLUGIN_METADATA, target);
}
