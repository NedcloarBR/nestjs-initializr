import { type PackageTarget, type ResolvedPackage, resolvePackage } from "./resolve-package.js";

export function getFastifyPackages(target: PackageTarget): ResolvedPackage[] {
	return [resolvePackage("@nestjs/platform-fastify", target), resolvePackage("fastify", target)];
}
