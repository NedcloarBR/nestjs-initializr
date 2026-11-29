import type { NestVersion } from "../nest-versions.js";
import { type ResolvedPackage, resolvePackage } from "./resolve-package.js";

export function getNodePackages(nestVersion: NestVersion): ResolvedPackage[] {
	return [resolvePackage("@nestjs/platform-node", nestVersion)];
}
