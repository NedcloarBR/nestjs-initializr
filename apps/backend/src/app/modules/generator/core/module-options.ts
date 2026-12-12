import { getPluginMetadata, type ModuleOption, pluginRegistry } from "../../../common/decorators/index.js";
import type { ModuleName } from "../../../constants/modules.js";
import type { MetadataDTO, ModuleOptionsMetadata, ModuleOptionValue } from "../dtos/metadata.dto.js";

function validateValue(label: string, option: ModuleOption, value: ModuleOptionValue): string[] {
	const values = option.values.join(", ");

	if (option.multiple) {
		const valid =
			Array.isArray(value) &&
			(option.optional || value.length > 0) &&
			new Set(value).size === value.length &&
			value.every((item) => option.values.includes(item));
		return valid ? [] : [`${label} must be a ${option.optional ? "" : "non-empty "}list of: ${values}`];
	}
	return typeof value === "string" && option.values.includes(value) ? [] : [`${label} must be one of: ${values}`];
}

/** Checks the `moduleOptions` sent by the user against the options each plugin declares */
export function validateModuleOptions(moduleOptions: ModuleOptionsMetadata = {}): string[] {
	return Object.entries(moduleOptions).flatMap(([moduleName, values]) => {
		const PluginClass = pluginRegistry.get(moduleName);
		const declared = new Map(Object.entries((PluginClass && getPluginMetadata(PluginClass)?.options) ?? {}));
		if (declared.size === 0) return [`Module "${moduleName}" has no options`];
		if (typeof values !== "object" || values === null) return [`Options of "${moduleName}" must be an object`];

		return Object.entries(values).flatMap(([name, value]) => {
			const option = declared.get(name);
			return option
				? validateValue(`Option "${moduleName}.${name}"`, option, value)
				: [`Module "${moduleName}" has no option "${name}"`];
		});
	});
}

/** Adds the plugins turned on by options (`enablesPlugins`) to the selected modules; expects validated options */
export function enableOptionPlugins(metadata: MetadataDTO): MetadataDTO {
	const modules = new Set(metadata.modules);

	for (const moduleName of metadata.modules ?? []) {
		const PluginClass = pluginRegistry.get(moduleName);
		const options = (PluginClass && getPluginMetadata(PluginClass)?.options) ?? {};

		for (const [name, option] of Object.entries(options)) {
			if (!(option.multiple && option.enablesPlugins)) continue;
			for (const value of metadata.moduleOptions?.[moduleName]?.[name] ?? option.default) {
				modules.add(`${moduleName}-${value}` as ModuleName);
			}
		}
	}

	return { ...metadata, modules: [...modules] };
}
