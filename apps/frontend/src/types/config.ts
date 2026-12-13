import type { ModuleOptionValues } from "@/constants/module-options";
import type { MainType, ModuleFormat, NestVersion } from "@/constants/nest-versions";
import type { NodeVersion } from "@/constants/node-versions";

export interface ConfigStructure {
	packageJson: {
		name: string;
		description: string;
		nodeVersion: NodeVersion;
	};
	mainType: MainType;
	/** Absent in configs saved before NestJS 12 support (NestJS 11, CommonJS) */
	nestVersion?: NestVersion;
	moduleFormat?: ModuleFormat;
	packageManager: "npm" | "yarn" | "pnpm";
	modules: string[];
	/** Absent in configs saved before modules had options */
	moduleOptions?: ModuleOptionValues;
	extras: string[];
	linterFormatter: "biome" | "eslint-prettier" | "oxlint-prettier";
	docker: boolean;
	testRunner: "jest" | "vitest";
	extraPackages: { name: string; version: string; dev: boolean }[];
}
