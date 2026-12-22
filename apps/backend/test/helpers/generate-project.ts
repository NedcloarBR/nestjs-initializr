import { pluginRegistry } from "../../src/app/common/decorators/index.js";
import type { GeneratorContext } from "../../src/app/common/interfaces/index.js";
import { PluginContainer } from "../../src/app/modules/generator/core/plugin-container.js";
import { PluginExecutor } from "../../src/app/modules/generator/core/plugin-executor.js";
import { loadPlugins } from "../../src/app/modules/generator/core/plugin-loader.js";
import { makeContext } from "./make-context.js";

/** Runs every plugin that applies to the selection and returns the content of the generated files by path */
export async function generateProject(metadata: Partial<GeneratorContext["metadata"]>) {
	await loadPlugins();
	const container = new PluginContainer();
	container.registerAll(pluginRegistry.getAll());

	const ctx = makeContext(metadata);
	const { files, packages, scripts, errors } = await new PluginExecutor(container).execute(
		ctx,
		ctx.metadata.modules ?? []
	);
	const contents = new Map(files.map(({ path, name, content }) => [path ? `${path}/${name}` : name, content]));

	return {
		errors,
		paths: [...contents.keys()],
		packages: packages.map(({ name }) => name),
		scripts: scripts.map(({ name }) => name),
		version: (name: string) => packages.find((pkg) => pkg.name === name)?.version,
		file: (path: string) => contents.get(path) ?? ""
	};
}
