import type { NestVersion } from "../nest-versions";
import type { MainType } from "../platforms";
import { getExpressPackages } from "./express-packages";
import { getFastifyPackages } from "./fastify-packages";
import { getNodePackages } from "./node-packages";
import type { ResolvedPackage } from "./resolve-package";

const PLATFORM_PACKAGES: Record<MainType, (nestVersion: NestVersion) => ResolvedPackage[]> = {
	fastify: getFastifyPackages,
	express: getExpressPackages,
	node: getNodePackages
};

export function getPlatformPackages(mainType: MainType, nestVersion: NestVersion): ResolvedPackage[] {
	return PLATFORM_PACKAGES[mainType](nestVersion);
}
