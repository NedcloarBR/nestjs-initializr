import {
	DEFAULT_NEST_VERSION,
	JEST_MIN_NODE_FOR_NEST_12,
	type ModuleFormat,
	type NestVersion
} from "../../../constants/nest-versions.js";
import { PLATFORM_ADAPTERS } from "../../../constants/platforms.js";
import { isStandardSchema } from "../../../constants/validators.js";
import type { MetadataDTO } from "../dtos/metadata.dto.js";

export function getNestVersion(metadata: MetadataDTO): NestVersion {
	return metadata.nestVersion ?? DEFAULT_NEST_VERSION;
}

export function getModuleFormat(metadata: MetadataDTO): ModuleFormat {
	return metadata.moduleFormat ?? "cjs";
}

/**
 * Validates combinations of NestJS version, module format, Node.js version and test runner
 * that produce a project that cannot install or run.
 */
export function validateCompatibility(metadata: MetadataDTO): string[] {
	const errors: string[] = [];
	const nestVersion = getNestVersion(metadata);
	const moduleFormat = getModuleFormat(metadata);
	const nodeVersion = metadata.packageJson.nodeVersion;

	if (moduleFormat === "esm" && nestVersion !== "12") {
		errors.push("ESM output requires NestJS 12");
	}

	if (!PLATFORM_ADAPTERS[metadata.mainType].nestVersions.includes(nestVersion)) {
		errors.push(
			`The "${metadata.mainType}" platform requires NestJS ${PLATFORM_ADAPTERS[metadata.mainType].nestVersions.join(" or ")}`
		);
	}

	if (metadata.mainType === "node" && metadata.modules?.includes("graphql")) {
		errors.push('GraphQL (Apollo) has no integration for the "node" platform, use fastify or express');
	}

	// nestjs-pino 5 needs Node.js 22.12, and its release for Node.js 20 does not accept NestJS 12
	if (metadata.logger === "pino" && nodeVersion === "20") {
		errors.push("The pino logger requires Node.js 22 or 24, use winston or native");
	}

	// NestJS 11 has no StandardSchemaValidationPipe nor { schema } in @Body()
	if (isStandardSchema(metadata.validator) && nestVersion !== "12") {
		errors.push(`The ${metadata.validator} validator requires NestJS 12, use class-validator`);
	}

	if (nestVersion === "12" && metadata.testRunner === "jest") {
		if (moduleFormat === "esm") {
			errors.push("Jest is not supported with ESM output, use Vitest instead");
		} else if (Number(nodeVersion) < Number(JEST_MIN_NODE_FOR_NEST_12)) {
			errors.push(`Jest with NestJS 12 requires Node.js ${JEST_MIN_NODE_FOR_NEST_12}+, use Vitest instead`);
		}
	}

	return errors;
}
