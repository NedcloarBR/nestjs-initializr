import type { NestVersion } from "../nest-versions";
import { type ResolvedPackage, resolvePackage } from "./resolve-package";

export function getFastifyPackages(nestVersion: NestVersion): ResolvedPackage[] {
	return [resolvePackage("@nestjs/platform-fastify", nestVersion), resolvePackage("fastify", nestVersion)];
}
