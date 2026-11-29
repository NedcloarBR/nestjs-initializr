import type { NestVersion } from "../nest-versions";
import { type ResolvedPackage, resolvePackage } from "./resolve-package";

export function getNodePackages(nestVersion: NestVersion): ResolvedPackage[] {
	return [resolvePackage("@nestjs/platform-node", nestVersion)];
}
