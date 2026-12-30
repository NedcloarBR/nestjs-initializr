import path from "node:path";
import type { GeneratedFile } from "../../../common/interfaces/index.js";
import { USAGE_SNIPPETS_DIR } from "./usage-notes.js";

const ALIAS_PREFIX = "@/";
const ALIAS_ROOT = "src";
/** Folders of TypeScript the build or the tests run: the sources and the e2e tests */
const SOURCE_ROOTS = [ALIAS_ROOT, "test"];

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
		if (isReadme(file)) return { ...file, content: transformSnippets(file.content, sourcePaths) };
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

/** The code in the README imports what the project has through `@/`, as the templates do */
function transformSnippets(markdown: string, sourcePaths: Set<string>): string {
	return markdown.replace(SPECIFIER_PATTERN, (match, prefix: string, quote: string, specifier: string) =>
		specifier.startsWith(ALIAS_PREFIX)
			? `${prefix}${quote}${rewriteSpecifier(specifier, USAGE_SNIPPETS_DIR, sourcePaths)}${quote}`
			: match
	);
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

const isReadme = (file: GeneratedFile): boolean => file.path === "" && file.name === "README.md";

function isTypeScriptFile(file: GeneratedFile): boolean {
	return (
		file.name.endsWith(".ts") && SOURCE_ROOTS.some((root) => file.path === root || file.path.startsWith(`${root}/`))
	);
}

function toPosix(value: string): string {
	return value.split(path.sep).join(path.posix.sep);
}
