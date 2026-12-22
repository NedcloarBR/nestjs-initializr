import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsIn, IsNotEmptyObject, IsObject, IsOptional, IsString, ValidateNested } from "class-validator";
import type { ExtraNames, ModuleNames } from "../../../../types/index.js";
import { ARCHITECTURES, type Architecture } from "../../../constants/architectures.js";
import { LINTER_FORMATTERS, type LinterFormatter } from "../../../constants/linter-formatters.js";
import { LOGGERS, type LoggerLibrary } from "../../../constants/loggers.js";
import { LEGACY_MODULE_NAMES, MODULE_NAMES } from "../../../constants/modules.js";
import {
	MODULE_FORMATS,
	type ModuleFormat,
	NEST_VERSIONS,
	type NestVersion
} from "../../../constants/nest-versions.js";
import { MAIN_TYPES, type MainType } from "../../../constants/platforms.js";
import { VALIDATORS, type Validator } from "../../../constants/validators.js";
import { DatabaseDTO } from "./database.dto.js";
import { ExtraPackagesDTO } from "./extra-packages.dto.js";
import { PackageJsonMetadataDTO } from "./package-json-metadata.dto.js";

export type ModuleOptionValue = string | string[];
export type ModuleOptionsMetadata = Record<string, Record<string, ModuleOptionValue>>;

const ACCEPTED_MODULES: readonly string[] = [...MODULE_NAMES, ...LEGACY_MODULE_NAMES];

function unknownModules(value: unknown): string[] {
	const names = Array.isArray(value) ? value : [value];
	return names.filter((name) => !ACCEPTED_MODULES.includes(name)).map(String);
}

export class MetadataDTO {
	@IsString()
	@IsIn(MAIN_TYPES, { message: `Main type must be one of: ${MAIN_TYPES.join(", ")}` })
	@ApiProperty({
		description: "The HTTP platform (node requires NestJS 12)",
		example: "fastify",
		enum: MAIN_TYPES
	})
	public readonly mainType!: MainType;

	@IsOptional()
	@IsString()
	@IsIn(NEST_VERSIONS, { message: `NestJS version must be one of: ${NEST_VERSIONS.join(", ")}` })
	@ApiProperty({
		description: "The NestJS major version (defaults to 11)",
		example: "12",
		enum: NEST_VERSIONS,
		required: false
	})
	public readonly nestVersion?: NestVersion;

	@IsOptional()
	@IsString()
	@IsIn(MODULE_FORMATS, { message: `Module format must be one of: ${MODULE_FORMATS.join(", ")}` })
	@ApiProperty({
		description: "The module format of the generated project (ESM requires NestJS 12; defaults to cjs)",
		example: "esm",
		enum: MODULE_FORMATS,
		required: false
	})
	public readonly moduleFormat?: ModuleFormat;

	@ValidateNested()
	@Type(() => PackageJsonMetadataDTO)
	@IsNotEmptyObject()
	@ApiProperty({ description: "The package.json metadata", type: PackageJsonMetadataDTO })
	public readonly packageJson!: PackageJsonMetadataDTO;

	@IsOptional()
	// Names only the rejected modules; the full list is in the OpenAPI schema
	@IsIn(ACCEPTED_MODULES, {
		each: true,
		message: ({ value }) => `Unknown modules: ${unknownModules(value).join(", ")}`
	})
	@ApiProperty({
		description: "The modules to include",
		example: ["config", "i18n"],
		enum: MODULE_NAMES,
		isArray: true
	})
	public readonly modules?: ModuleNames[];

	@IsOptional()
	@IsObject()
	@ApiProperty({
		description: "Options of the selected modules, by module and option name (defaults apply when omitted)",
		example: { nestwhats: { platforms: ["whatsapp-web.js", "baileys"] } },
		type: "object",
		additionalProperties: { type: "object", additionalProperties: true }
	})
	public readonly moduleOptions?: ModuleOptionsMetadata;

	@IsString()
	@IsIn(["npm", "yarn", "pnpm"])
	@ApiProperty({ description: "The package manager to use", example: "yarn" })
	public readonly packageManager!: "npm" | "yarn" | "pnpm";

	@IsOptional()
	@IsString({ each: true })
	@ApiProperty({ description: "The extra options to include", example: ["cors"] })
	public readonly extras?: ExtraNames[];

	@IsOptional()
	@IsString()
	@IsIn(LINTER_FORMATTERS)
	@ApiProperty({ description: "The linter/formatter to use", example: "biome" })
	public readonly linterFormatter?: LinterFormatter;

	@IsOptional()
	@IsString()
	@IsIn(LOGGERS, { message: `Logger must be one of: ${LOGGERS.join(", ")}` })
	@ApiProperty({
		description:
			"The logger of the application (the plain one of NestJS when omitted); its options go in moduleOptions.logger",
		example: "pino",
		enum: LOGGERS,
		required: false
	})
	public readonly logger?: LoggerLibrary;

	@IsOptional()
	@IsString()
	@IsIn(VALIDATORS, { message: `Validator must be one of: ${VALIDATORS.join(", ")}` })
	@ApiProperty({
		description:
			"What validates request data and environment variables; zod, valibot and arktype (Standard Schema) need NestJS 12",
		example: "zod",
		enum: VALIDATORS,
		default: "class-validator",
		required: false
	})
	public readonly validator?: Validator;

	@IsOptional()
	@IsString()
	@IsIn(ARCHITECTURES, { message: `Architecture must be one of: ${ARCHITECTURES.join(", ")}` })
	@ApiProperty({
		description: "How the modules are organized: feature folders by role, Hexagonal layers or Clean Architecture",
		example: "hexagonal",
		enum: ARCHITECTURES,
		default: "feature",
		required: false
	})
	public readonly architecture?: Architecture;

	@IsOptional()
	@IsBoolean()
	@ApiProperty({ description: "Whether to use Docker", example: true })
	public readonly docker?: boolean;

	@IsOptional()
	@IsString()
	@IsIn(["jest", "vitest"])
	@ApiProperty({ description: "The test runner to use", example: "vitest" })
	public readonly testRunner?: "jest" | "vitest";

	@IsOptional()
	@ValidateNested()
	@Type(() => ExtraPackagesDTO)
	@ApiProperty({ description: "The extra packages to include", type: [ExtraPackagesDTO] })
	public readonly extraPackages?: ExtraPackagesDTO[];

	@IsOptional()
	@ValidateNested()
	@Type(() => DatabaseDTO)
	@ApiProperty({
		description: "Superseded by moduleOptions; still accepted from configurations saved before it",
		type: [DatabaseDTO],
		deprecated: true,
		required: false
	})
	public readonly database?: DatabaseDTO[];
}
