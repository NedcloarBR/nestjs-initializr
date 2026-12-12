import { getPluginMetadata, type ModuleOption, pluginRegistry } from "../../../common/decorators/index.js";
import type { ModuleOptionsMetadata, ModuleOptionValue } from "../dtos/metadata.dto.js";

function validateValue(label: string, option: ModuleOption, value: ModuleOptionValue): string[] {
	const allowed = `must be ${option.multiple ? "a non-empty list of" : "one of"}: ${option.values.join(", ")}`;

	if (option.multiple) {
		const valid =
			Array.isArray(value) &&
			value.length > 0 &&
			new Set(value).size === value.length &&
			value.every((item) => option.values.includes(item));
		return valid ? [] : [`${label} ${allowed}`];
	}
	return typeof value === "string" && option.values.includes(value) ? [] : [`${label} ${allowed}`];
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
