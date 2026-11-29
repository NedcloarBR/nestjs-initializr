import type { NestVersion } from "../nest-versions.js";
import { type ResolvedPackage, resolvePackage } from "./resolve-package.js";

export function getFastifyPackages(nestVersion: NestVersion): ResolvedPackage[] {
	return [resolvePackage("@nestjs/platform-fastify", nestVersion), resolvePackage("fastify", nestVersion)];
}
