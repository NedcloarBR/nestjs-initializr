import { type ClassDeclaration, type Decorator, type MethodDeclaration, Project } from "ts-morph";

export const API_DOCS_STATE = "api-docs:contributions";
export const SWAGGER_PACKAGE = "@nestjs/swagger";

/** Nobody has to prove who they are on the operation */
export const API_SECURITY_NONE = "ApiSecurity({})";

/** Decorators of @nestjs/swagger for the classes and methods that have another decorator */
export interface ApiDocsRule {
	/** Start of the decorator looked for, like `@Idempotent(` */
	on: string;
	/** Folder the rule is limited to, for decorators that mean something else in other modules */
	within?: string;
	/** Calls to add, like `ApiSecurity("admin-token")` */
	add: string[];
}

/**
 * What the OpenAPI document cannot find out by itself (see BasePlugin.addApiDocs): DTOs, validations, answers and
 * comments are read by the compiler plugin of @nestjs/swagger
 */
export interface ApiDocsContribution {
	/** Calls of DocumentBuilder, like `addBearerAuth()` */
	builder?: string[];
	rules?: ApiDocsRule[];
}

type Documented = ClassDeclaration | MethodDeclaration;

const isSecurity = (call: string) => call.startsWith("ApiSecurity(");

function callsFor(decorators: readonly Decorator[], rules: readonly ApiDocsRule[]): string[] {
	const texts = decorators.map((decorator) => decorator.getText());
	const calls = rules.filter(({ on }) => texts.some((text) => text.startsWith(on))).flatMap(({ add }) => add);
	const unique = [...new Set(calls)];
	// A route without a signed-in user may still ask for a key
	const secured = unique.some((call) => isSecurity(call) && call !== API_SECURITY_NONE);
	return secured ? unique.filter((call) => call !== API_SECURITY_NONE) : unique;
}

function decorate(target: Documented, rules: readonly ApiDocsRule[]): string[] {
	const calls = callsFor(target.getDecorators(), rules);
	const names = calls.map((call) => call.slice(0, call.indexOf("(")));
	target.addDecorators(calls.map((call, index) => ({ name: `${names[index]}${call.slice(call.indexOf("("))}` })));
	return names;
}

/** The controller with the decorators of every rule that applies to it, or the same source when none does */
export function documentController(source: string, path: string, rules: readonly ApiDocsRule[]): string {
	const applicable = rules.filter(({ within }) => !within || path.startsWith(`${within}/`));
	if (applicable.length === 0) return source;

	const file = new Project({ useInMemoryFileSystem: true }).createSourceFile("temp.controller.ts", source);
	const names = new Set(
		file
			.getClasses()
			.flatMap((controller) => [controller, ...controller.getMethods()])
			.flatMap((target) => decorate(target, applicable))
	);
	if (names.size === 0) return source;

	const isLocal = (specifier: string) => specifier.startsWith(".") || specifier.startsWith("@/");
	const imports = file.getImportDeclarations();
	const next = imports.findIndex((item) => {
		const specifier = item.getModuleSpecifierValue();
		return isLocal(specifier) || specifier > SWAGGER_PACKAGE;
	});
	file.insertImportDeclaration(next === -1 ? imports.length : next, {
		moduleSpecifier: SWAGGER_PACKAGE,
		namedImports: [...names].sort()
	});
	return file.getFullText();
}
