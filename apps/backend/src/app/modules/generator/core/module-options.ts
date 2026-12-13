import {
	type ChoiceRequirements,
	getPluginMetadata,
	type ModuleOption,
	pluginRegistry
} from "../../../common/decorators/index.js";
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

interface SelectedChoices {
	moduleName: string;
	name: string;
	option: ModuleOption;
	choices: string[];
}

/** Choices of every option of the selected modules, with the defaults filled in */
function selectedChoices({ modules = [], moduleOptions }: MetadataDTO): SelectedChoices[] {
	return modules.flatMap((moduleName) => {
		const PluginClass = pluginRegistry.get(moduleName);
		const options = (PluginClass && getPluginMetadata(PluginClass)?.options) ?? {};
		return Object.entries(options).map(([name, option]) => ({
			moduleName,
			name,
			option,
			choices: [moduleOptions?.[moduleName]?.[name] ?? option.default].flat()
		}));
	});
}

function missingRequirements(requirements: ChoiceRequirements, metadata: MetadataDTO): string[] {
	const { docker, platforms, nodeVersions } = requirements;
	const missing: string[] = [];
	if (docker && !metadata.docker) missing.push("Docker");
	if (platforms && !platforms.includes(metadata.mainType)) missing.push(`the ${platforms.join(" or ")} platform`);
	if (nodeVersions && !nodeVersions.includes(metadata.packageJson.nodeVersion)) {
		missing.push(`Node.js ${nodeVersions.join(", ")}`);
	}
	return missing;
}

/** Checks what the chosen values, defaults included, need from the project; expects validated options */
export function validateChoiceRequirements(metadata: MetadataDTO): string[] {
	return selectedChoices(metadata).flatMap(({ moduleName, name, option, choices }) =>
		choices.flatMap((choice) => {
			const missing = missingRequirements(option.requires?.[choice] ?? {}, metadata);
			return missing.length > 0
				? [`Option "${moduleName}.${name}": "${choice}" requires ${missing.join(" and ")}`]
				: [];
		})
	);
}

/** Adds the plugins turned on by options (`enablesPlugins`) to the selected modules; expects validated options */
export function enableOptionPlugins(metadata: MetadataDTO): MetadataDTO {
	const modules = new Set(metadata.modules);
	for (const { moduleName, option, choices } of selectedChoices(metadata)) {
		if (!(option.multiple && option.enablesPlugins)) continue;
		const prefix = option.enablesPlugins === true ? `${moduleName}-` : option.enablesPlugins.prefix;
		for (const choice of choices) modules.add(`${prefix}${choice}` as ModuleName);
	}
	return { ...metadata, modules: [...modules] };
}
