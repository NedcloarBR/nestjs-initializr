import type { NestVersion, NodeVersion } from "../nest-versions.js";
import { DEV_NPM_DEPENDENCIES, NPM_DEPENDENCIES } from "./npm-packages.js";
import { NEST_VERSION_OVERRIDES, NODE_VERSION_OVERRIDES } from "./version-overrides.js";

export type NpmPackageKey = keyof typeof NPM_DEPENDENCIES;
export type DevNpmPackageKey = keyof typeof DEV_NPM_DEPENDENCIES;

export interface ResolvedPackage {
	name: string;
	version: string;
	dev: boolean;
}

/** What a generated project targets; package versions are resolved against it */
export interface PackageTarget {
	nestVersion: NestVersion;
	nodeVersion: NodeVersion;
}

/** Baseline (NestJS 11) version, then the NestJS major override, then the Node.js version override */
function resolveVersion(key: NpmPackageKey | DevNpmPackageKey, baseline: string, target: PackageTarget): string {
	return NODE_VERSION_OVERRIDES[target.nodeVersion][key] ?? NEST_VERSION_OVERRIDES[target.nestVersion][key] ?? baseline;
}

export function resolvePackage(key: NpmPackageKey, target: PackageTarget): ResolvedPackage {
	const pkg = NPM_DEPENDENCIES[key];
	return { name: pkg.name, version: resolveVersion(key, pkg.version, target), dev: false };
}

export function resolveDevPackage(key: DevNpmPackageKey, target: PackageTarget): ResolvedPackage {
	const pkg = DEV_NPM_DEPENDENCIES[key];
	return { name: pkg.name, version: resolveVersion(key, pkg.version, target), dev: true };
}
