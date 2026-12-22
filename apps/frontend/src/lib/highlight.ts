import type { HighlighterCore, LanguageRegistration, ThemedToken, ThemeRegistration } from "shiki/core";

type Grammar = () => Promise<{ default: LanguageRegistration[] }>;

/** Only the languages of the files the generator writes, each loaded the first time it is shown */
const GRAMMARS = {
	typescript: () => import("shiki/langs/typescript.mjs"),
	javascript: () => import("shiki/langs/javascript.mjs"),
	json: () => import("shiki/langs/json.mjs"),
	yaml: () => import("shiki/langs/yaml.mjs"),
	markdown: () => import("shiki/langs/markdown.mjs"),
	docker: () => import("shiki/langs/docker.mjs"),
	prisma: () => import("shiki/langs/prisma.mjs"),
	sql: () => import("shiki/langs/sql.mjs"),
	shellscript: () => import("shiki/langs/shellscript.mjs"),
	dotenv: () => import("shiki/langs/dotenv.mjs"),
	handlebars: () => import("shiki/langs/handlebars.mjs"),
	html: () => import("shiki/langs/html.mjs"),
	pug: () => import("shiki/langs/pug.mjs"),
	graphql: () => import("shiki/langs/graphql.mjs"),
	ini: () => import("shiki/langs/ini.mjs")
} satisfies Record<string, Grammar>;

export type CodeLanguage = keyof typeof GRAMMARS;

const BY_EXTENSION: Record<string, CodeLanguage> = {
	ts: "typescript",
	mts: "typescript",
	cts: "typescript",
	js: "javascript",
	mjs: "javascript",
	cjs: "javascript",
	json: "json",
	yml: "yaml",
	yaml: "yaml",
	md: "markdown",
	prisma: "prisma",
	sql: "sql",
	sh: "shellscript",
	hbs: "handlebars",
	ejs: "html",
	html: "html",
	pug: "pug",
	graphql: "graphql",
	gql: "graphql",
	toml: "ini"
};

/** Language of a file by its name; null for plain text */
export function languageOf(path: string): CodeLanguage | null {
	const name = path.split("/").pop() ?? path;
	if (name === "Dockerfile" || name.endsWith(".Dockerfile")) return "docker";
	if (name.startsWith(".env")) return "dotenv";
	if (path.startsWith(".husky/")) return "shellscript";
	const extension = name.includes(".") ? name.split(".").pop() : undefined;
	return extension ? (BY_EXTENSION[extension] ?? null) : null;
}

const style = (foreground: string, scope: string[], fontStyle?: string) => ({
	scope,
	settings: { foreground, ...(fontStyle && { fontStyle }) }
});

/** Code blocks are dark in both themes of the site; the accents follow its red */
const THEME: ThemeRegistration = {
	name: "initializr",
	type: "dark",
	fg: "#e4dfe0",
	bg: "#151112",
	settings: [
		style("#6c6466", ["comment", "punctuation.definition.comment"], "italic"),
		style("#8f8789", ["punctuation", "meta.brace"]),
		style("#ff6b8b", [
			"keyword",
			"keyword.control",
			"punctuation.definition.template-expression",
			"entity.name.tag",
			"markup.heading",
			"punctuation.definition.heading"
		]),
		style("#c4a1ff", [
			"storage",
			"storage.type",
			"storage.modifier",
			"keyword.operator.new",
			"keyword.operator.expression"
		]),
		style("#8fd5e3", ["keyword.operator", "punctuation.separator.key-value"]),
		style("#9ed39a", ["string", "punctuation.definition.string", "markup.inline.raw.string"]),
		style("#f8a66b", ["constant", "constant.numeric", "constant.language", "variable.other.constant", "string.regexp"]),
		style("#7eb6ff", [
			"entity.name.function",
			"support.function",
			"meta.function-call entity.name.function",
			"markup.underline.link"
		]),
		style("#f5cf72", [
			"entity.name.type",
			"entity.name.class",
			"entity.other.inherited-class",
			"support.class",
			"support.type",
			"support.type.primitive",
			"variable.other.class",
			"new.expr entity.name.type"
		]),
		style("#ff8fab", ["meta.decorator punctuation.decorator", "meta.decorator entity.name.function"]),
		style("#8fd5e3", [
			"variable.other.property",
			"variable.other.object.property",
			"meta.object-literal.key",
			"support.variable.property",
			"support.type.property-name",
			"variable.other.env",
			"variable.key"
		]),
		style("#f0c9a0", ["variable.parameter"], "italic"),
		style("#e4dfe0", ["markup.bold"], "bold"),
		style("#e4dfe0", ["markup.italic"], "italic")
	]
};

let highlighter: Promise<HighlighterCore> | undefined;

async function createHighlighter(): Promise<HighlighterCore> {
	const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([
		import("shiki/core"),
		import("shiki/engine/javascript")
	]);
	return createHighlighterCore({
		themes: [THEME],
		langs: [],
		engine: createJavaScriptRegexEngine()
	});
}

/** Lines of the code split into colored tokens */
export async function highlight(code: string, language: CodeLanguage): Promise<ThemedToken[][]> {
	highlighter ??= createHighlighter();
	const instance = await highlighter;
	if (!instance.getLoadedLanguages().includes(language)) {
		await instance.loadLanguage((await GRAMMARS[language]()).default);
	}
	return instance.codeToTokensBase(code, { lang: language, theme: THEME.name ?? "" });
}
