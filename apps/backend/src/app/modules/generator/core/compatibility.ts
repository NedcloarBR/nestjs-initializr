import {
	DEFAULT_NEST_VERSION,
	JEST_MIN_NODE_FOR_NEST_12,
	type ModuleFormat,
	type NestVersion,
	SUPPORTED_NODE_VERSIONS
} from "@/app/constants/nest-versions";
import type { MetadataDTO } from "../dtos/metadata.dto";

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
