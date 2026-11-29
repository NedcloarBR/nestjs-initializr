import type { NestVersion } from "../nest-versions";
import { type ResolvedPackage, resolvePackage } from "./resolve-package";

export function getExpressPackages(nestVersion: NestVersion): ResolvedPackage[] {
	return [resolvePackage("@nestjs/platform-express", nestVersion), resolvePackage("express", nestVersion)];
}
