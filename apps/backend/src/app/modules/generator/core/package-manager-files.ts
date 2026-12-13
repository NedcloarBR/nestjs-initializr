import type { GeneratedFile } from "../../../common/interfaces/index.js";
import type { PackageOverride } from "../../../constants/packages/index.js";

/**
 * Every dependency with a build script that a generated project can pull in, and whether it may run.
 * pnpm 11+ fails the install (ERR_PNPM_IGNORED_BUILDS) on unapproved ones, and Yarn 4.14+ skips them, which leaves
 * native modules without their binaries. Entries for packages that are not installed are ignored.
 */
const BUILD_SCRIPTS: Record<string, boolean> = {
	"@prisma/engines": true, // prisma migrate engines
	prisma: true,
	"better-sqlite3": true, // native binary, used by the SQLite adapter of Prisma
	"@swc/core": true, // native binary check (nest swc builder, vitest via unplugin-swc)
	puppeteer: true, // downloads the Chrome that whatsapp-web.js drives
	"@apollo/protobufjs": false, // legacy CLI setup, not needed at runtime
	necord: false,
	baileys: false, // only checks the Node.js version
	protobufjs: false, // only warns about version ranges (from baileys)
	"@scarf/scarf": false // install telemetry from swagger-ui-dist
};

function pnpmWorkspace(overrides: PackageOverride[]): GeneratedFile {
	const entries = Object.entries(BUILD_SCRIPTS)
		.map(([name, allowed]) => `  ${name.startsWith("@") ? `"${name}"` : name}: ${allowed}`)
		.join("\n");
	const overrideEntries = overrides
		.map(({ name, version, parent }) => `  "${parent}>${name}": "${version}"\n`)
		.join("");
	const overridesBlock = overrideEntries && `overrides:\n${overrideEntries}`;
	return { name: "pnpm-workspace.yaml", path: "", content: `allowBuilds:\n${entries}\n${overridesBlock}` };
}

/** Yarn defaults to Plug'n'Play, which plain `node dist/main.js` (start:prod, Docker) cannot resolve packages from */
const yarnConfig: GeneratedFile = { name: ".yarnrc.yml", path: "", content: "nodeLinker: node-modules\n" };

/** Root files a package manager needs besides package.json and the lockfile */
export function getPackageManagerFiles(packageManager: string, overrides: PackageOverride[] = []): GeneratedFile[] {
	if (packageManager === "pnpm") return [pnpmWorkspace(overrides)];
	if (packageManager === "yarn") return [yarnConfig];
	return [];
}

/** Yarn reads the approved build scripts from the root package.json */
export function getPackageJsonBuildApprovals(packageManager: string): object {
	if (packageManager !== "yarn") return {};
	const approved = Object.entries(BUILD_SCRIPTS).filter(([, allowed]) => allowed);
	return { dependenciesMeta: Object.fromEntries(approved.map(([name]) => [name, { built: true }])) };
}

/** Overrides go in package.json for npm and yarn; pnpm reads them from pnpm-workspace.yaml */
export function getPackageJsonOverrides(packageManager: string, overrides: PackageOverride[]): object {
	if (overrides.length === 0) return {};
	if (packageManager === "npm") {
		const byParent: Record<string, Record<string, string>> = {};
		for (const { name, version, parent } of overrides) byParent[parent] = { ...byParent[parent], [name]: version };
		return { overrides: byParent };
	}
	if (packageManager === "yarn") {
		return {
			resolutions: Object.fromEntries(overrides.map(({ name, version, parent }) => [`${parent}/${name}`, version]))
		};
	}
	return {};
}
