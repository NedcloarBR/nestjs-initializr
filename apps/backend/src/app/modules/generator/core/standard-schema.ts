import { type ClassDeclaration, Project, type PropertyDeclaration, type SourceFile, SyntaxKind } from "ts-morph";
import type { StandardSchemaValidator } from "../../../constants/validators.js";

/**
 * Templates are written with class-validator. With a Standard Schema library, every class validated with it becomes a
 * schema of the same name, which is also the type of what it validates: `defineConfig(..., AppEnvironment, ...)` and
 * `body: SignUpDto` stay as they are, and the route parameters get `{ schema }`.
 */

type Decorators = Map<string, string[]>;

interface Field {
	name: string;
	decorators: Decorators;
	optional: boolean;
	initializer?: string;
	docs: string[];
}

type Kind =
	| { type: "email" | "url" | "port" | "numeric" | "boolean-string" | "boolean" }
	| { type: "strings"; nonEmpty: boolean }
	| { type: "in" | "enum"; values: string }
	| { type: "integer"; min?: string; max?: string }
	| { type: "string"; min?: string; max?: string };

const VALIDATION_PACKAGES = new Set(["class-validator", "class-transformer"]);
/** Decorators that only adjust another rule */
const MODIFIERS = new Set([
	"IsOptional",
	"Type",
	"IsNotEmpty",
	"MinLength",
	"MaxLength",
	"Min",
	"Max",
	"IsString",
	"ArrayNotEmpty"
]);
const KIND_DECORATORS = [
	"IsEmail",
	"IsUrl",
	"IsIn",
	"IsEnum",
	"IsPort",
	"IsNumberString",
	"IsBooleanString",
	"IsInt",
	"IsBoolean",
	"IsArray"
];
const PARAMETER_DECORATORS = new Set(["Body", "Query", "Param"]);
const PORT = String.raw`/^\d{1,5}$/`;
const NUMERIC = String.raw`/^-?\d+(\.\d+)?$/`;
const BOOLEAN_STRINGS = '["true", "false", "1", "0"]';

/** Rules decided by a single decorator, in the order they win */
const SIMPLE_KINDS: [decorator: string, type: Kind["type"]][] = [
	["IsEmail", "email"],
	["IsUrl", "url"],
	["IsPort", "port"],
	["IsNumberString", "numeric"],
	["IsBooleanString", "boolean-string"],
	["IsBoolean", "boolean"]
];

function kindOf({ name, decorators }: Field): Kind {
	const unknown = [...decorators.keys()].filter((key) => !(MODIFIERS.has(key) || KIND_DECORATORS.includes(key)));
	if (unknown.length > 0) throw new Error(`No Standard Schema rule for @${unknown.join(", @")} of ${name}`);
	const arg = (key: string) => decorators.get(key)?.[0];
	const values = arg("IsIn") ?? arg("IsEnum");
	if (values) return { type: decorators.has("IsIn") ? "in" : "enum", values };
	if (decorators.has("IsArray")) return { type: "strings", nonEmpty: decorators.has("ArrayNotEmpty") };
	const simple = SIMPLE_KINDS.find(([decorator]) => decorators.has(decorator) && !decorators.has("IsInt"));
	if (simple) return { type: simple[1] } as Kind;
	if (decorators.has("IsInt")) return { type: "integer", min: arg("Min"), max: arg("Max") };
	// @MinLength and friends only apply to strings
	const isString = ["IsString", "IsNotEmpty", "MinLength", "MaxLength"].some((key) => decorators.has(key));
	if (!isString) throw new Error(`No validation rule for ${name}`);
	return {
		type: "string",
		min: arg("MinLength") ?? (decorators.has("IsNotEmpty") ? "1" : undefined),
		max: arg("MaxLength")
	};
}

const zodRules: Record<Kind["type"], (kind: Kind) => string> = {
	email: () => "z.email()",
	url: () => "z.url()",
	port: () => `z.string().regex(${PORT})`,
	numeric: () => `z.string().regex(${NUMERIC})`,
	"boolean-string": () => `z.enum(${BOOLEAN_STRINGS})`,
	boolean: () => "z.boolean()",
	strings: (kind) => `z.array(z.string())${"nonEmpty" in kind && kind.nonEmpty ? ".min(1)" : ""}`,
	in: (kind) => `z.enum(${"values" in kind ? kind.values : ""})`,
	enum: (kind) => `z.enum(${"values" in kind ? kind.values : ""})`,
	integer: (kind) => `z.coerce.number().int()${bounds(kind, ".min", ".max")}`,
	string: (kind) => `z.string()${bounds(kind, ".min", ".max")}`
};

const valibotRules: Record<Kind["type"], (kind: Kind) => string> = {
	email: () => "v.pipe(v.string(), v.email())",
	url: () => "v.pipe(v.string(), v.url())",
	port: () => `v.pipe(v.string(), v.regex(${PORT}))`,
	numeric: () => `v.pipe(v.string(), v.regex(${NUMERIC}))`,
	"boolean-string": () => `v.picklist(${BOOLEAN_STRINGS})`,
	boolean: () => "v.boolean()",
	strings: (kind) =>
		"nonEmpty" in kind && kind.nonEmpty ? "v.pipe(v.array(v.string()), v.minLength(1))" : "v.array(v.string())",
	in: (kind) => `v.picklist(${"values" in kind ? kind.values : ""})`,
	enum: (kind) => `v.enum(${"values" in kind ? kind.values : ""})`,
	integer: (kind) =>
		`v.pipe(v.union([v.string(), v.number()]), v.transform(Number), v.integer()${bounds(kind, ", v.minValue", ", v.maxValue")})`,
	string: (kind) => {
		const checks = bounds(kind, ", v.minLength", ", v.maxLength");
		return checks ? `v.pipe(v.string()${checks})` : "v.string()";
	}
};

/** An array literal passes its items; anything else is spread */
const spread = (values: string) =>
	values.startsWith("[") && values.endsWith("]") ? values.slice(1, -1) : `...${values}`;

const arktypeRules: Record<Kind["type"], (kind: Kind) => string> = {
	email: () => '"string.email"',
	url: () => '"string.url"',
	port: () => `type(${PORT})`,
	numeric: () => `type(${NUMERIC})`,
	"boolean-string": () => `type.enumerated(${spread(BOOLEAN_STRINGS)})`,
	boolean: () => '"boolean"',
	strings: (kind) => ("nonEmpty" in kind && kind.nonEmpty ? '"string[] > 0"' : '"string[]"'),
	in: (kind) => `type.enumerated(${"values" in kind ? spread(kind.values) : ""})`,
	enum: (kind) => `type.valueOf(${"values" in kind ? kind.values : ""})`,
	integer: (kind) =>
		`type("string.integer.parse | number.integer").to(type.number${bounds(kind, ".atLeast", ".atMost")})`,
	string: (kind) => `type.string${bounds(kind, ".atLeastLength", ".atMostLength")}`
};

function bounds(kind: Kind, min: string, max: string): string {
	if (!("min" in kind || "max" in kind)) return "";
	return `${kind.min ? `${min}(${kind.min})` : ""}${kind.max ? `${max}(${kind.max})` : ""}`;
}

interface Library {
	imports: (wrap: boolean) => string[];
	rules: Record<Kind["type"], (kind: Kind) => string>;
	optional: (rule: string, initializer?: string) => string;
	key: (field: Field) => string;
	object: (entries: string) => string;
	/** The schema and its type, both named `name` */
	declare: (name: string, object: string, wrap: boolean) => string;
}

const LIBRARIES: Record<StandardSchemaValidator, Library> = {
	zod: {
		imports: () => ['import { z } from "zod";'],
		rules: zodRules,
		optional: (rule, initializer) => (initializer ? `${rule}.default(${initializer})` : `${rule}.optional()`),
		key: ({ name }) => name,
		object: (entries) => `z.object({\n${entries}\n})`,
		declare: (name, object) => `const ${name} = ${object};\nexport type ${name} = z.output<typeof ${name}>;`
	},
	valibot: {
		imports: (wrap) => [
			'import * as v from "valibot";',
			...(wrap ? ['import { toStandardJsonSchema } from "@valibot/to-json-schema";'] : [])
		],
		rules: valibotRules,
		optional: (rule, initializer) => (initializer ? `v.optional(${rule}, ${initializer})` : `v.optional(${rule})`),
		key: ({ name }) => name,
		object: (entries) => `v.object({\n${entries}\n})`,
		// The OpenAPI document reads the JSON Schema that toStandardJsonSchema adds
		declare: (name, object, wrap) =>
			wrap
				? `const ${name}Schema = ${object};\nexport const ${name} = toStandardJsonSchema(${name}Schema);\nexport type ${name} = v.InferOutput<typeof ${name}Schema>;`
				: `const ${name} = ${object};\nexport type ${name} = v.InferOutput<typeof ${name}>;`
	},
	arktype: {
		imports: () => ['import { type } from "arktype";'],
		rules: arktypeRules,
		optional: (rule, initializer) => (initializer ? `type(${rule}).default(${initializer})` : rule),
		key: ({ name, optional, initializer }) => (optional && !initializer ? `"${name}?"` : name),
		// Keys the schema does not declare are dropped, as the ValidationPipe whitelist did
		object: (entries) => `type({\n  "+": "delete",\n${entries}\n})`,
		declare: (name, object) => `const ${name} = ${object};\nexport type ${name} = typeof ${name}.infer;`
	}
};

function readField(property: PropertyDeclaration): Field {
	const decorators: Decorators = new Map(
		property
			.getDecorators()
			.map((decorator) => [decorator.getName(), decorator.getArguments().map((arg) => arg.getText())])
	);
	return {
		name: property.getName(),
		decorators,
		optional: decorators.has("IsOptional") || property.hasQuestionToken() || property.hasInitializer(),
		initializer: property.getInitializer()?.getText(),
		docs: property.getJsDocs().map((doc) => doc.getText())
	};
}

function schemaOf(cls: ClassDeclaration, library: Library, wrap: boolean): string {
	const entries = cls.getProperties().map((property) => {
		const field = readField(property);
		const rule = library.rules[kindOf(field).type](kindOf(field));
		const value = field.optional ? library.optional(rule, field.initializer) : rule;
		return [...field.docs, `${library.key(field)}: ${value}`].map((line) => `  ${line}`).join("\n");
	});
	const docs = cls
		.getJsDocs()
		.map((doc) => `${doc.getText()}\n`)
		.join("");
	const declaration = library.declare(cls.getNameOrThrow(), library.object(entries.join(",\n")), wrap);
	return `${docs}${cls.isExported() ? declaration.replace(/^const /m, "export const ") : declaration}`;
}

const validatedClasses = (file: SourceFile) => {
	const imported = new Set(
		file
			.getImportDeclarations()
			.filter((declaration) => VALIDATION_PACKAGES.has(declaration.getModuleSpecifierValue()))
			.flatMap((declaration) => declaration.getNamedImports().map((named) => named.getName()))
	);
	return file
		.getClasses()
		.filter((cls) =>
			cls.getProperties().some((property) => property.getDecorators().some((d) => imported.has(d.getName())))
		);
};

/** `@Body() body: SignUpDto` becomes `@Body({ schema: SignUpDto }) body: SignUpDto`, with SignUpDto imported as a value */
function addSchemas(file: SourceFile, schemas: ReadonlySet<string>): void {
	for (const decorator of file.getDescendantsOfKind(SyntaxKind.Decorator)) {
		const parameter = decorator.getParentIfKind(SyntaxKind.Parameter);
		const typeName = parameter?.getTypeNode()?.getText();
		if (!(parameter && typeName && schemas.has(typeName) && PARAMETER_DECORATORS.has(decorator.getName()))) continue;
		if (decorator.getArguments().length > 0)
			throw new Error(`@${decorator.getName()} of ${typeName} already has arguments`);
		decorator.addArgument(`{ schema: ${typeName} }`);
		for (const declaration of file.getImportDeclarations()) {
			const named = declaration.getNamedImports().find((item) => item.getName() === typeName);
			if (!named) continue;
			declaration.setIsTypeOnly(false);
			named.setIsTypeOnly(false);
		}
	}
}

function replaceValidationPipes(file: SourceFile): void {
	const pipes = file
		.getDescendantsOfKind(SyntaxKind.NewExpression)
		.filter((expression) => expression.getExpression().getText() === "ValidationPipe");
	if (pipes.length === 0) return;
	for (const pipe of pipes) pipe.replaceWithText("new StandardSchemaValidationPipe()");
	const common = file.getImportDeclaration("@nestjs/common");
	common
		?.getNamedImports()
		.find((named) => named.getName() === "ValidationPipe")
		?.remove();
	common?.addNamedImport("StandardSchemaValidationPipe");
}

function removeValidationImports(file: SourceFile): void {
	for (const declaration of file.getImportDeclarations()) {
		if (VALIDATION_PACKAGES.has(declaration.getModuleSpecifierValue())) declaration.remove();
	}
}

export interface StandardSchemaResult {
	/** Content of every file that changed, by path */
	changed: Map<string, string>;
	/** Whether a file still imports class-validator or class-transformer */
	usesClassValidator: boolean;
}

/**
 * Rewrites the TypeScript files of a project for a Standard Schema library. `wrap` adds what the OpenAPI document of
 * @nestjs/swagger needs to describe the request schemas, when the library does not have it built in
 */
export function toStandardSchema(
	files: ReadonlyMap<string, string>,
	validator: StandardSchemaValidator,
	{ wrap }: { wrap: boolean }
): StandardSchemaResult {
	const library = LIBRARIES[validator];
	const project = new Project({ useInMemoryFileSystem: true, skipFileDependencyResolution: true });
	const sources = [...files]
		.filter(([path]) => path.endsWith(".ts"))
		.map(([path, content]) => project.createSourceFile(`/project${path}`, content, { overwrite: true }));

	const schemas = new Set<string>();
	const changed = new Set<SourceFile>();
	for (const file of sources) {
		const classes = validatedClasses(file);
		if (classes.length === 0) continue;
		// Environment schemas are never documented
		const wrapHere = wrap && !file.getFilePath().includes("/src/config/");
		for (const cls of classes) {
			schemas.add(cls.getNameOrThrow());
			cls.replaceWithText(schemaOf(cls, library, wrapHere));
		}
		removeValidationImports(file);
		file.insertStatements(0, `${library.imports(wrapHere).join("\n")}\n`);
		changed.add(file);
	}
	for (const file of sources) {
		const before = file.getFullText();
		addSchemas(file, schemas);
		replaceValidationPipes(file);
		if (file.getFullText() !== before) changed.add(file);
	}

	return {
		changed: new Map([...changed].map((file) => [file.getFilePath().replace(/^\/project/, ""), file.getFullText()])),
		usesClassValidator: sources.some((file) =>
			file.getImportDeclarations().some((declaration) => VALIDATION_PACKAGES.has(declaration.getModuleSpecifierValue()))
		)
	};
}
