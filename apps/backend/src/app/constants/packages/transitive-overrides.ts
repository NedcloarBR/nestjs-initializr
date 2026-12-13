import { NEST_VERSIONS, type NestVersion, NODE_VERSIONS, type NodeVersion } from "../nest-versions.js";
import type { PackageTarget } from "./resolve-package.js";

interface TransitiveOverride {
	name: string;
	version: string;
	/** Package that holds the vulnerable version; the override only applies to what it installs */
	parent: string;
	/** Plugin dependency that brings the parent in; every project has it when omitted */
	requires?: string;
	/** NestJS majors that need it; all when omitted */
	nestVersions?: NestVersion[];
	/** Node.js versions that need it; all when omitted */
	nodeVersions?: NodeVersion[];
}

export type PackageOverride = Pick<TransitiveOverride, "name" | "version" | "parent">;

/**
 * Fixes for versions other packages pin, within the same major: vulnerable releases, or ones without binaries
 * for a supported Node.js.
 * Remove an entry once its parent accepts the fixed version.
 */
const TRANSITIVE_OVERRIDES: TransitiveOverride[] = [
	{ name: "minimatch", version: "^11.0.10", parent: "@nestjs/cli", nestVersions: ["12"] },
	{ name: "effect", version: "^3.22.1", parent: "@prisma/config", requires: "prisma" },
	{ name: "unzipper", version: "^0.12.5", parent: "whatsapp-web.js", requires: "whatsapp-web.js" },
	{ name: "@graphql-tools/utils", version: "^12.0.2", parent: "@apollo/server", requires: "@apollo/server" },
	{
		name: "@graphql-tools/utils",
		version: "^12.0.2",
		parent: "@nestjs/graphql",
		requires: "@nestjs/graphql",
		nestVersions: ["11"]
	},
	{ name: "ws", version: "^8.23.0", parent: "@nestjs/graphql", requires: "@nestjs/graphql", nestVersions: ["11"] },
	// 12.10 stopped publishing binaries for Node.js 20, so the install would need a C++ compiler
	{
		name: "better-sqlite3",
		version: "~12.9.0",
		parent: "@prisma/adapter-better-sqlite3",
		requires: "@prisma/adapter-better-sqlite3",
		nodeVersions: ["20"]
	}
];

export function getPackageOverrides(
	dependencies: string[],
	{ nestVersion, nodeVersion }: PackageTarget
): PackageOverride[] {
	return TRANSITIVE_OVERRIDES.filter(
		({ requires, nestVersions = NEST_VERSIONS, nodeVersions = NODE_VERSIONS }) =>
			(!requires || dependencies.includes(requires)) &&
			nestVersions.includes(nestVersion) &&
			nodeVersions.includes(nodeVersion)
	).map(({ name, version, parent }) => ({ name, version, parent }));
}
