import path from "node:path";
import type { GeneratedFile } from "../../../common/interfaces/index.js";

const ALIAS_PREFIX = "@/";
const ALIAS_ROOT = "src";

const SPECIFIER_PATTERN = /(\bfrom\s+|\bimport\s+|\bimport\s*\(\s*)(["'])([^"']+)\2/g;

/**
 * Converts generated CommonJS-style TypeScript sources to native ESM (NodeNext):
 * - relative and `@/` alias specifiers become relative paths with explicit `.js` / `/index.js`
 * - `__dirname` / `__filename` become `import.meta.dirname` / `import.meta.filename`
 *
 * Aliases are rewritten to relative paths because Node's ESM loader does not read tsconfig `paths`.
 */
export function transformToEsm(files: GeneratedFile[]): GeneratedFile[] {
	const sourcePaths = new Set(files.filter(isTypeScriptFile).map((file) => toPosix(path.join(file.path, file.name))));

	return files.map((file) => {
		if (!isTypeScriptFile(file)) return file;

		const fileDir = toPosix(file.path);
		const content = file.content
			.replace(SPECIFIER_PATTERN, (match, prefix: string, quote: string, specifier: string) => {
				const rewritten = rewriteSpecifier(specifier, fileDir, sourcePaths);
				return rewritten === specifier ? match : `${prefix}${quote}${rewritten}${quote}`;
			})
			.replace(/\b__dirname\b/g, "import.meta.dirname")
			.replace(/\b__filename\b/g, "import.meta.filename");

		return { ...file, content };
	});
}

function rewriteSpecifier(specifier: string, fileDir: string, sourcePaths: Set<string>): string {
	const isAlias = specifier.startsWith(ALIAS_PREFIX);
	const isRelative = specifier.startsWith("./") || specifier.startsWith("../");
	if (!(isAlias || isRelative)) return specifier;
	if (/\.(m?js|json)$/.test(specifier)) return specifier;

	const target = isAlias
		? path.posix.join(ALIAS_ROOT, specifier.slice(ALIAS_PREFIX.length))
		: path.posix.join(fileDir, specifier);

	const isDirectory = !sourcePaths.has(`${target}.ts`) && sourcePaths.has(`${target}/index.ts`);
	const resolved = isDirectory ? `${target}/index.js` : `${target}.js`;

	const relative = path.posix.relative(fileDir, resolved);
	return relative.startsWith(".") ? relative : `./${relative}`;
}

function isTypeScriptFile(file: GeneratedFile): boolean {
	return file.name.endsWith(".ts") && (file.path === ALIAS_ROOT || file.path.startsWith(`${ALIAS_ROOT}/`));
}

function toPosix(value: string): string {
	return value.split(path.sep).join(path.posix.sep);
}
