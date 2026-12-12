export const NEST_VERSIONS = ["11", "12"] as const;
export type NestVersion = (typeof NEST_VERSIONS)[number];
export const DEFAULT_NEST_VERSION: NestVersion = "11";

/** One value per supported NestJS major (see BasePlugin.forNestVersion) */
export type NestVersionVariants<T> = Record<NestVersion, T>;

export const MODULE_FORMATS = ["cjs", "esm"] as const;
export type ModuleFormat = (typeof MODULE_FORMATS)[number];

export const NODE_VERSIONS = ["20", "21", "22", "23", "24"] as const;
export type NodeVersion = (typeof NODE_VERSIONS)[number];

export const SUPPORTED_NODE_VERSIONS: Record<NestVersion, readonly NodeVersion[]> = {
	"11": NODE_VERSIONS,
	"12": ["20", "22", "24"]
};

/** First minor of each Node.js major with require(esm), which CommonJS projects need to load ESM-only packages */
const REQUIRE_ESM_NODE_ENGINES: Partial<Record<NodeVersion, string>> = {
	"20": ">=20.19.0",
	"22": ">=22.12.0"
};

/** Jest can only load the ESM-only NestJS 12 packages on Node 24.9+ */
export const JEST_MIN_NODE_FOR_NEST_12: NodeVersion = "24";

/** Module packages published as ESM only, which raise the Node.js minimum of NestJS 11 projects too */
export const ESM_ONLY_PACKAGES: ReadonlySet<string> = new Set(["nestwhats"]);

/** Every NestJS 12 package is ESM only, so it always needs require(esm) */
export function resolveNodeEngine(nestVersion: NestVersion, nodeVersion: NodeVersion, needsRequireEsm = false): string {
	const minimum = needsRequireEsm || nestVersion === "12" ? REQUIRE_ESM_NODE_ENGINES[nodeVersion] : undefined;
	return minimum ?? `>=${nodeVersion}`;
}
