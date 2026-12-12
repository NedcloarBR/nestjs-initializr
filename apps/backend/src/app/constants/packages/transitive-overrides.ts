import { NEST_VERSIONS, type NestVersion } from "../nest-versions.js";

interface TransitiveOverride {
	name: string;
	version: string;
	/** Package that holds the vulnerable version; the override only applies to what it installs */
	parent: string;
	/** Plugin dependency that brings the parent in; every project has it when omitted */
	requires?: string;
	/** NestJS majors that need it; all when omitted */
	nestVersions?: NestVersion[];
}

export type PackageOverride = Pick<TransitiveOverride, "name" | "version" | "parent">;

/**
 * Fixes for vulnerabilities in versions other packages pin, when the fix is in the same major.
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
	{ name: "ws", version: "^8.23.0", parent: "@nestjs/graphql", requires: "@nestjs/graphql", nestVersions: ["11"] }
];

export function getPackageOverrides(dependencies: string[], nestVersion: NestVersion): PackageOverride[] {
	return TRANSITIVE_OVERRIDES.filter(
		({ requires, nestVersions = NEST_VERSIONS }) =>
			(!requires || dependencies.includes(requires)) && nestVersions.includes(nestVersion)
	).map(({ name, version, parent }) => ({ name, version, parent }));
}
