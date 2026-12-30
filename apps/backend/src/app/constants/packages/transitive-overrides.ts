import { NEST_VERSIONS, type NestVersion, NODE_VERSIONS, type NodeVersion } from "../nest-versions.js";
import type { PackageTarget } from "./resolve-package.js";

interface TransitiveOverride {
	name: string;
	version: string;
	/** Package that holds the vulnerable version; the override only applies to what it installs */
	parent: string;
	/** Plugin dependencies that bring the parent in, all of them needed; every project has it when omitted */
	requires?: string | string[];
	/** NestJS majors that need it; all when omitted */
	nestVersions?: NestVersion[];
	/** Node.js versions that need it; all when omitted */
	nodeVersions?: NodeVersion[];
}

export type PackageOverride = Pick<TransitiveOverride, "name" | "version" | "parent">;

/**
 * Fixes for versions other packages pin, within the same major: vulnerable releases, or ones without binaries
 * for a supported Node.js. Also a peer range its parent stopped updating.
 * Remove an entry once its parent accepts the fixed version.
 */
const TRANSITIVE_OVERRIDES: TransitiveOverride[] = [
	{ name: "minimatch", version: "^11.0.10", parent: "@nestjs/cli", nestVersions: ["12"] },
	{ name: "effect", version: "^3.22.1", parent: "@prisma/config", requires: "prisma" },
	{ name: "mysql2", version: "^3.25.0", parent: "prisma", requires: "prisma" },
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
	},
	// Version 5 accepts up to 9, but @nestjs/platform-fastify 11 requires 10, which it runs on
	{
		name: "@fastify/static",
		version: "^10.1.12",
		parent: "@nestjs/serve-static",
		requires: ["@nestjs/serve-static", "@fastify/static"],
		nestVersions: ["11"]
	}
];

export function getPackageOverrides(
	dependencies: string[],
	{ nestVersion, nodeVersion }: PackageTarget
): PackageOverride[] {
	return TRANSITIVE_OVERRIDES.filter(
		({ requires, nestVersions = NEST_VERSIONS, nodeVersions = NODE_VERSIONS }) =>
			[requires ?? []].flat().every((name) => dependencies.includes(name)) &&
			nestVersions.includes(nestVersion) &&
			nodeVersions.includes(nodeVersion)
	).map(({ name, version, parent }) => ({ name, version, parent }));
}
