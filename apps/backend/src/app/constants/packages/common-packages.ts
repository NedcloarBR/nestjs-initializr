import {
	type DevNpmPackageKey,
	type NpmPackageKey,
	type PackageTarget,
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

export function getCommonPackages(target: PackageTarget): ResolvedPackage[] {
	return [
		...COMMON_PACKAGES.map((key) => resolvePackage(key, target)),
		...COMMON_DEV_PACKAGES.map((key) => resolveDevPackage(key, target))
	];
}
