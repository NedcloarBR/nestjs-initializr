import { type PackageTarget, type ResolvedPackage, resolvePackage } from "./resolve-package.js";

export function getExpressPackages(target: PackageTarget): ResolvedPackage[] {
	return [resolvePackage("@nestjs/platform-express", target), resolvePackage("express", target)];
}
