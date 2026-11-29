import type { MainType, ModuleFormat, NestVersion } from "@/constants/nest-versions";

export interface ConfigStructure {
	packageJson: {
		name: string;
		description: string;
		nodeVersion: "20" | "21" | "22" | "23" | "24";
	};
	mainType: MainType;
	/** Absent in configs saved before NestJS 12 support (NestJS 11, CommonJS) */
	nestVersion?: NestVersion;
	moduleFormat?: ModuleFormat;
	packageManager: "npm" | "yarn" | "pnpm";
	modules: string[];
	extras: string[];
	linterFormatter: "biome" | "eslint-prettier" | "oxlint-prettier";
	docker: boolean;
	testRunner: "jest" | "vitest";
	extraPackages: { name: string; version: string; dev: boolean }[];
	database?: { module: "prisma"; prismaType: "postgres" | "mysql" | "sqlite" | "mongodb" | "sqlserver" }[];
}
