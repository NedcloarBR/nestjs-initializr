import type { NestVersion } from "../nest-versions.js";
import type { MainType } from "../platforms.js";
import { getExpressPackages } from "./express-packages.js";
import { getFastifyPackages } from "./fastify-packages.js";
import { getNodePackages } from "./node-packages.js";
import type { ResolvedPackage } from "./resolve-package.js";

const PLATFORM_PACKAGES: Record<MainType, (nestVersion: NestVersion) => ResolvedPackage[]> = {
	fastify: getFastifyPackages,
	express: getExpressPackages,
	node: getNodePackages
};

export function getPlatformPackages(mainType: MainType, nestVersion: NestVersion): ResolvedPackage[] {
	return PLATFORM_PACKAGES[mainType](nestVersion);
}
