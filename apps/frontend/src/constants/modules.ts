import { ModuleCategory, type ModuleType } from "@/types/module";

const rawModules = [
	{
		title: "@nestjs/config",
		name: "config",
		descriptionKey: "Modules.config.description",
		iconType: "svg",
		category: ModuleCategory.CONFIG
	},
	{
		title: "Swagger",
		name: "swagger",
		descriptionKey: "Modules.swagger.description",
		iconType: "svg",
		category: ModuleCategory.DOCUMENTATION
	},
	{
		title: "Necord",
		name: "necord",
		descriptionKey: "Modules.necord.description",
		iconType: "svg",
		category: ModuleCategory.UTILITY
	},
	{
		title: "NestWhats",
		name: "nestwhats",
		descriptionKey: "Modules.nestwhats.description",
		iconType: "svg",
		category: ModuleCategory.UTILITY
	},
	{
		title: "GraphQL",
		name: "graphql",
		descriptionKey: "Modules.graphql.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "Husky",
		name: "husky",
		descriptionKey: "Modules.husky.description",
		iconType: "svg",
		category: ModuleCategory.CONFIG
	},
	{
		title: "NestJS i18n",
		name: "i18n",
		descriptionKey: "Modules.i18n.description",
		iconType: "svg",
		category: ModuleCategory.UTILITY
	},
	{
		title: "@nedcloarbr/nestjs-toolkit",
		name: "toolkit",
		descriptionKey: "Modules.toolkit.description",
		iconType: "svg",
		category: ModuleCategory.UTILITY
	},
	{
		title: "nestjs-prisma",
		name: "nestjs-prisma",
		descriptionKey: "Modules.nestjs-prisma.description",
		iconType: "svg",
		category: ModuleCategory.DATABASE
	},
	{
		title: "Prisma Standalone",
		name: "prisma-standalone",
		descriptionKey: "Modules.prisma-standalone.description",
		iconType: "svg",
		category: ModuleCategory.DATABASE
	}
] as const;

export type ModuleName = (typeof rawModules)[number]["name"];

export function getModuleTitle(name: string): string {
	return rawModules.find((module) => module.name === name)?.title ?? name;
}

/** Names used by configs saved before they matched the generator's plugin names */
const legacyModuleNames: Record<string, ModuleName> = {
	"nestjs-i18n": "i18n",
	"nestjs-toolkit": "toolkit"
};

export function normalizeModuleNames(names: string[] = []): string[] {
	return [...new Set(names.map((name) => legacyModuleNames[name] ?? name))];
}

export const modules = (t: (key: string) => string) => {
	const newModules = (rawModules as unknown as ModuleType[]).map((mod) => ({
		...mod,
		description: t(mod.descriptionKey)
	}));
	return newModules;
};

export const moduleConflicts: Record<string, ModuleName[]> = {
	"nestjs-prisma": ["prisma-standalone"],
	"prisma-standalone": ["nestjs-prisma"]
};

export const linterFormatterRequiredModules: ModuleName[] = ["husky"];
