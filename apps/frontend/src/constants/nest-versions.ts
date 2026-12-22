import type { ModuleName } from "./modules";
import type { NodeVersion } from "./node-versions";

export const nestVersions = ["12", "11"] as const;
export type NestVersion = (typeof nestVersions)[number];
export const defaultNestVersion: NestVersion = "12";

export const moduleFormats = ["cjs", "esm"] as const;
export type ModuleFormat = (typeof moduleFormats)[number];

export const mainTypes = ["fastify", "express", "node"] as const;
export type MainType = (typeof mainTypes)[number];

export const mainTypeLabels: Record<MainType, string> = {
	fastify: "Fastify",
	express: "Express",
	node: "Node"
};

export const mainTypeNestVersions: Record<MainType, readonly NestVersion[]> = {
	fastify: ["11", "12"],
	express: ["11", "12"],
	node: ["12"]
};

/** Modules whose generated code or packages only work on some NestJS majors */
export const moduleNestVersions: Partial<Record<ModuleName, readonly NestVersion[]>> = {
	"nestjs-prisma": ["11"],
	storage: ["12"],
	authentication: ["12"],
	resilience: ["12"],
	mcp: ["12"],
	ai: ["12"],
	webhooks: ["12"]
};

/** Modules whose packages need a newer Node.js than the oldest LTS */
export const moduleNodeVersions: Partial<Record<ModuleName, readonly NodeVersion[]>> = {
	webhooks: ["22", "24"],
	ai: ["22", "24"],
	opentelemetry: ["22", "24"]
};

export const mainTypeIncompatibleModules: Partial<Record<MainType, readonly ModuleName[]>> = {
	node: ["graphql"]
};

const jestMinNodeForNest12 = 24;

export interface CompatibilitySelection {
	nestVersion: NestVersion;
	moduleFormat: ModuleFormat;
	nodeVersion: string;
	mainType: MainType;
}

export function isModuleSupported(
	name: ModuleName,
	{ nestVersion, mainType, nodeVersion }: Pick<CompatibilitySelection, "nestVersion" | "mainType" | "nodeVersion">
): boolean {
	if (moduleNestVersions[name]?.includes(nestVersion) === false) return false;
	if (moduleNodeVersions[name]?.includes(nodeVersion as NodeVersion) === false) return false;
	return !mainTypeIncompatibleModules[mainType]?.includes(name);
}

export function isJestSupported({ nestVersion, moduleFormat, nodeVersion }: CompatibilitySelection): boolean {
	if (nestVersion !== "12") return true;
	return moduleFormat === "cjs" && Number(nodeVersion) >= jestMinNodeForNest12;
}
