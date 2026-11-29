import type { MainType } from "../platforms.js";
import { getExpressPackages } from "./express-packages.js";
import { getFastifyPackages } from "./fastify-packages.js";
import { getNodePackages } from "./node-packages.js";
import type { PackageTarget, ResolvedPackage } from "./resolve-package.js";

const PLATFORM_PACKAGES: Record<MainType, (target: PackageTarget) => ResolvedPackage[]> = {
	fastify: getFastifyPackages,
	express: getExpressPackages,
	node: getNodePackages
};

export function getPlatformPackages(mainType: MainType, target: PackageTarget): ResolvedPackage[] {
	return PLATFORM_PACKAGES[mainType](target);
}
