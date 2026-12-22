import { posix } from "node:path";

/** AppModule of the generated project: modules are added to its `imports` unless a plugin names another file */
export const APP_MODULE_DIR = "src/app";
export const APP_MODULE_FILE = `${APP_MODULE_DIR}/app.module.ts`;

/** Import specifier of `target` (from the project root, without extension) as seen from the file `from` */
export function relativeImport(from: string, target: string): string {
	const specifier = posix.relative(posix.dirname(from), target);
	return specifier.startsWith(".") ? specifier : `./${specifier}`;
}

/** Guards shared by several modules */
export const COMMON_GUARDS_DIR = "src/common/guards";

/** Translations, mail templates and other files that are not code, by kind; nest-cli.json copies them next to the build */
export const ASSETS_DIR = "src/assets";
export const ASSETS_GLOB = "assets/**/*";

/** `ASSETS_DIR` at runtime, for code anywhere in the project */
export const assetsPathTemplate = {
	name: "assets.ts",
	path: "src/common",
	content: `
import { join } from "node:path";

/** src/assets after the build: translations, mail templates and the other files that are not code */
export const ASSETS_DIR = join(__dirname, "..", "assets");
`.trim()
};
