import type { NestVersion } from "../nest-versions.js";
import { type ResolvedPackage, resolvePackage } from "./resolve-package.js";

export function getExpressPackages(nestVersion: NestVersion): ResolvedPackage[] {
	return [resolvePackage("@nestjs/platform-express", nestVersion), resolvePackage("express", nestVersion)];
}
