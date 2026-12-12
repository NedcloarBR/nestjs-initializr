import type { GeneratedFile } from "../../../common/interfaces/index.js";

/**
 * pnpm 11+ fails the install (ERR_PNPM_IGNORED_BUILDS) when a dependency has an unapproved build script,
 * so every dependency with one that a generated project can pull in is listed explicitly.
 * Entries for packages that are not installed are ignored.
 */
const PNPM_ALLOW_BUILDS: Record<string, boolean> = {
	"@prisma/engines": true, // prisma migrate engines
	prisma: true,
	"@swc/core": true, // native binary check (nest swc builder, vitest via unplugin-swc)
	puppeteer: true, // downloads the Chrome that whatsapp-web.js drives
	"@apollo/protobufjs": false, // legacy CLI setup, not needed at runtime
	necord: false,
	baileys: false, // only checks the Node.js version
	protobufjs: false, // only warns about version ranges (from baileys)
	"@scarf/scarf": false // install telemetry from swagger-ui-dist
};

function pnpmWorkspace(): GeneratedFile {
	const entries = Object.entries(PNPM_ALLOW_BUILDS)
		.map(([name, allowed]) => `  ${name.startsWith("@") ? `"${name}"` : name}: ${allowed}`)
		.join("\n");
	return { name: "pnpm-workspace.yaml", path: "", content: `allowBuilds:\n${entries}\n` };
}

/** Yarn defaults to Plug'n'Play, which plain `node dist/main.js` (start:prod, Docker) cannot resolve packages from */
const yarnConfig: GeneratedFile = { name: ".yarnrc.yml", path: "", content: "nodeLinker: node-modules\n" };

/** Root files a package manager needs besides package.json and the lockfile */
export function getPackageManagerFiles(packageManager: string): GeneratedFile[] {
	if (packageManager === "pnpm") return [pnpmWorkspace()];
	if (packageManager === "yarn") return [yarnConfig];
	return [];
}
