import type { StaticTemplate } from "../../../../../../types/index.js";
import type { ModuleFormat, NestVersion, NestVersionVariants } from "../../../../../constants/nest-versions.js";

export interface ConfigFilesOptions {
	nestVersion: NestVersion;
	moduleFormat: ModuleFormat;
	testRunner?: "jest" | "vitest";
	/** The config types of the toolkit use a symbol it does not export, so declarations of them cannot be emitted */
	declaration: boolean;
	strictNullChecks?: boolean;
}

export const nestCliTemplate: StaticTemplate = {
	name: "nest-cli.json",
	path: "",
	content: `
{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src",
  "compilerOptions": {
    "deleteOutDir": true
  }
}
`.trim()
};

export const gitignoreTemplate: StaticTemplate = {
	name: ".gitignore",
	path: "",
	content: `
node_modules
dist
coverage
*.log
*.tsbuildinfo
# Yarn: the release stays in the repository, so everyone runs the same version
.yarn/*
!.yarn/releases
.DS_Store

.env
.env.*
!.env.example
`.trim()
};

export const tsconfigTemplate: StaticTemplate = {
	name: "tsconfig.json",
	path: "",
	content: `
{
  "compilerOptions": {
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "resolvePackageJsonExports": true,
    "declaration": true,
    "removeComments": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "allowSyntheticDefaultImports": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "target": "ES2023",
    "sourceMap": true,
    "outDir": "./dist",
    "typeRoots": ["./node_modules/@types", "./src/types"],
    "incremental": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "rootDir": ".",
    "paths": {
      "@/*": ["./src/*"]
    }
  }
}
`.trim()
};

/**
 * Root-level .ts files (jest/vitest/prisma configs) must stay out of the build,
 * otherwise tsc's computed rootDir becomes "." and the output lands in dist/src.
 * The incremental state lives in dist because `nest build` empties that folder: kept outside, as rootDir makes
 * it by default, the next build would find nothing to emit.
 */
export const tsconfigBuildTemplate: StaticTemplate = {
	name: "tsconfig.build.json",
	path: "",
	content: `
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "rootDir": "./src",
    "tsBuildInfoFile": "./dist/tsconfig.build.tsbuildinfo"
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist", "test", "**/*spec.ts"]
}
`.trim()
};

/**
 * TypeScript 6 (required by NestJS 12 schematics) deprecates `baseUrl` and `module: commonjs`
 * and defaults `types` to `[]`, `strict` to `true` and `rootDir` to the tsconfig directory.
 * `module: nodenext` emits CommonJS or ESM depending on package.json "type".
 */
function nest12TsconfigTemplate({
	moduleFormat,
	testRunner,
	declaration,
	strictNullChecks
}: ConfigFilesOptions): StaticTemplate {
	const types = [
		"node",
		...(testRunner === "jest" ? ["jest"] : []),
		...(testRunner === "vitest" ? ["vitest/globals"] : [])
	];

	const compilerOptions: Record<string, unknown> = {
		module: "nodenext",
		moduleResolution: "nodenext",
		resolvePackageJsonExports: true,
		esModuleInterop: true,
		resolveJsonModule: true,
		declaration,
		removeComments: true,
		emitDecoratorMetadata: true,
		experimentalDecorators: true,
		allowSyntheticDefaultImports: true,
		target: "ES2023",
		sourceMap: true,
		// TypeScript 7, which oxlint type-checks with, refuses to infer it; tsconfig.build.json narrows it to src
		rootDir: ".",
		outDir: "./dist",
		incremental: true,
		forceConsistentCasingInFileNames: true,
		skipLibCheck: true,
		strict: false,
		// ArkType infers nothing without it
		...(strictNullChecks && { strictNullChecks: true }),
		types,
		...(moduleFormat === "cjs" && { paths: { "@/*": ["./src/*"] } })
	};

	return {
		name: "tsconfig.json",
		path: "",
		content: JSON.stringify({ compilerOptions }, null, 2)
	};
}

export function configFilesTemplates(options: ConfigFilesOptions): StaticTemplate[] {
	const tsconfigByVersion: NestVersionVariants<() => StaticTemplate> = {
		"11": () => tsconfigTemplate,
		"12": () => nest12TsconfigTemplate(options)
	};
	return [nestCliTemplate, tsconfigByVersion[options.nestVersion](), tsconfigBuildTemplate];
}
