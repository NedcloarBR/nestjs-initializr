import type { NestVersion } from "../nest-versions.js";
import { DEV_NPM_DEPENDENCIES, NPM_DEPENDENCIES } from "./npm-packages.js";
import { NEST_VERSION_OVERRIDES } from "./version-overrides.js";

export type NpmPackageKey = keyof typeof NPM_DEPENDENCIES;
export type DevNpmPackageKey = keyof typeof DEV_NPM_DEPENDENCIES;

export interface ResolvedPackage {
	name: string;
	version: string;
	dev: boolean;
}

export function resolvePackage(key: NpmPackageKey, nestVersion: NestVersion): ResolvedPackage {
	const pkg = NPM_DEPENDENCIES[key];
	return { name: pkg.name, version: NEST_VERSION_OVERRIDES[nestVersion][key] ?? pkg.version, dev: false };
}

export function resolveDevPackage(key: DevNpmPackageKey, nestVersion: NestVersion): ResolvedPackage {
	const pkg = DEV_NPM_DEPENDENCIES[key];
	return { name: pkg.name, version: NEST_VERSION_OVERRIDES[nestVersion][key] ?? pkg.version, dev: true };
}
