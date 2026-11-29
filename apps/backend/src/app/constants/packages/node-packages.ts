import { type PackageTarget, type ResolvedPackage, resolvePackage } from "./resolve-package.js";

export function getNodePackages(target: PackageTarget): ResolvedPackage[] {
	return [resolvePackage("@nestjs/platform-node", target)];
}
