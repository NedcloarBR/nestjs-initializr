export type { ExtraNames, ModuleNames, ModuleTemplate, Template } from "../../../types/index.js";
export type { MetadataDTO } from "../../modules/generator/dtos/metadata.dto.js";
export { createContext, type GeneratorContext } from "./generator-context.interface.js";
export type {
	FileUpdate,
	GeneratedFile,
	IGeneratorPlugin,
	PackageDependency,
	PluginConstants,
	PluginConstructor,
	PluginResult,
	Script
} from "./generator-plugin.interface.js";
