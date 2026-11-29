import { readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Logger } from "@nestjs/common";
import { getPluginMetadata, pluginRegistry } from "../../../common/decorators/index.js";

const logger = new Logger("PluginLoader");

const PLUGINS_DIR = path.resolve(import.meta.dirname, "../plugins");
const PLUGIN_FILE = /\.plugin\.(ts|js)$/;

/**
 * Lists `*.plugin.ts` (source, tests) or `*.plugin.js` (build output) files under `dir`
 */
export function findPluginFiles(dir: string = PLUGINS_DIR): string[] {
	return readdirSync(dir, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile() && PLUGIN_FILE.test(entry.name) && !entry.name.endsWith(".d.ts"))
		.map((entry) => path.join(entry.parentPath, entry.name))
		.sort();
}

/**
 * Auto-discovers and imports all plugin files from the plugins directory.
 * Importing a plugin module runs its @Plugin decorator, which registers it in the plugin registry.
 */
export async function loadPlugins(dir: string = PLUGINS_DIR): Promise<void> {
	const startTime = Date.now();
	logger.log("🔍 Discovering plugins...");

	const files = findPluginFiles(dir);
	logger.debug(`Found ${files.length} plugin file(s)`);

	const initialCount = pluginRegistry.size;
	const failedPlugins: string[] = [];

	for (const file of files) {
		try {
			await import(pathToFileURL(file).href);
		} catch (error) {
			failedPlugins.push(path.relative(dir, file));
			logger.error(`  ❌ Failed to load ${path.relative(dir, file)}:`, error);
		}
	}

	const newPlugins = pluginRegistry.getAll().slice(initialCount);
	const pluginNames = newPlugins.map((p) => {
		const meta = getPluginMetadata(p);
		return meta?.displayName || meta?.name || "unknown";
	});

	for (const PluginClass of newPlugins) {
		const meta = getPluginMetadata(PluginClass);
		if (meta) {
			const priority = meta.priority ? ` (priority: ${meta.priority})` : "";
			logger.debug(`  📦 ${meta.displayName || meta.name}${priority}`);
		}
	}

	const duration = Date.now() - startTime;

	if (failedPlugins.length === 0) {
		logger.log(`✅ Loaded ${newPlugins.length} plugin(s) in ${duration}ms`);
		logger.log(`📋 ${pluginNames.join(", ")}`);
		return;
	}

	logger.warn(`⚠️  Loaded ${newPlugins.length} plugin(s), ${failedPlugins.length} failed in ${duration}ms`);
}
