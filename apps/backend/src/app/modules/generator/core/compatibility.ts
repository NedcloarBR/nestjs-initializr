import {
	DEFAULT_NEST_VERSION,
	JEST_MIN_NODE_FOR_NEST_12,
	type ModuleFormat,
	type NestVersion,
	SUPPORTED_NODE_VERSIONS
} from "../../../constants/nest-versions.js";
import { PLATFORM_ADAPTERS } from "../../../constants/platforms.js";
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

	if (!SUPPORTED_NODE_VERSIONS[nestVersion].includes(nodeVersion)) {
		errors.push(
			`Node.js ${nodeVersion} is not supported by NestJS ${nestVersion} (supported: ${SUPPORTED_NODE_VERSIONS[nestVersion].join(", ")})`
		);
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
