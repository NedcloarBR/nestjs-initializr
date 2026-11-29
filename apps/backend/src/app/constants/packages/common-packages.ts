import type { NestVersion } from "../nest-versions.js";
import {
	type DevNpmPackageKey,
	type NpmPackageKey,
	type ResolvedPackage,
	resolveDevPackage,
	resolvePackage
} from "./resolve-package.js";

const COMMON_PACKAGES: NpmPackageKey[] = ["@nestjs/common", "@nestjs/core", "reflect-metadata", "rxjs"];

const COMMON_DEV_PACKAGES: DevNpmPackageKey[] = [
	"@types/node",
	"@nestjs/cli",
	"@nestjs/schematics",
	"globals",
	"source-map-support",
	"ts-loader",
	"ts-node",
	"tsconfig-paths",
	"typescript",
	"@swc/cli",
	"@swc/core"
];

export function getCommonPackages(nestVersion: NestVersion): ResolvedPackage[] {
	return [
		...COMMON_PACKAGES.map((key) => resolvePackage(key, nestVersion)),
		...COMMON_DEV_PACKAGES.map((key) => resolveDevPackage(key, nestVersion))
	];
}
