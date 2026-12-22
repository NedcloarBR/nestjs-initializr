import path from "node:path/posix";
import { type ParameterDeclaration, Project, type SourceFile, SyntaxKind } from "ts-morph";

/**
 * Hexagonal and Clean Architecture: a `*.repository.ts` becomes a port in domain/ (an abstract class with the public
 * signatures, which is also the injection token) and an adapter in infrastructure/ that implements it. Whoever injected
 * the repository now depends on the port; the module binds the port to the adapter
 */

/** Prefix of the adapter, from what the repository imports */
const ADAPTER_PREFIXES: [keyword: string, prefix: string][] = [
	["typeorm", "TypeOrm"],
	["prisma", "Prisma"],
	["drizzle", "Drizzle"],
	["sequelize", "Sequelize"],
	["mongoose", "Mongoose"]
];

export interface RepositorySplit {
	port: string;
	adapter: string;
	portName: string;
	adapterName: string;
	/** `typeorm-users.repository.ts` */
	adapterFile: string;
}

function adapterPrefix(source: SourceFile): { keyword: string; prefix: string } {
	const specifiers = source
		.getImportDeclarations()
		.map((declaration) => declaration.getModuleSpecifierValue().toLowerCase());
	const [keyword, prefix] = ADAPTER_PREFIXES.find(([candidate]) =>
		specifiers.some((specifier) => specifier.includes(candidate))
	) ?? ["persistent", "Persistent"];
	return { keyword, prefix };
}

/** In a port a parameter with a default value becomes optional: only the adapter knows the default */
function signatureOf(parameter: ParameterDeclaration): string {
	if (!parameter.hasInitializer()) return parameter.getText();
	const type = parameter.getTypeNode()?.getText() ?? "unknown";
	return `${parameter.getName()}?: ${type}`;
}

function portOf(source: SourceFile, portName: string, adapterName: string): string | undefined {
	const repository = source.getClassOrThrow(portName);
	const methods = repository
		.getMethods()
		.filter(
			(method) => !(method.hasModifier(SyntaxKind.PrivateKeyword) || method.hasModifier(SyntaxKind.ProtectedKeyword))
		);
	if (methods.length === 0 || methods.some((method) => !method.getReturnTypeNode())) return undefined;

	const signatures = methods.map((method) => {
		const docs = method
			.getJsDocs()
			.map((doc) => `  ${doc.getText()}\n`)
			.join("");
		const parameters = method.getParameters().map(signatureOf).join(", ");
		return `${docs}  public abstract ${method.getName()}(${parameters}): ${method.getReturnTypeNodeOrThrow().getText()};`;
	});
	const used = signatures.join("\n");
	const imports = source.getImportDeclarations().flatMap((declaration) => {
		const names = declaration
			.getNamedImports()
			.map((named) => named.getName())
			.filter((name) => new RegExp(`\\b${name}\\b`).test(used));
		return names.length > 0
			? [`import type { ${names.join(", ")} } from "${declaration.getModuleSpecifierValue()}";`]
			: [];
	});
	return `${imports.join("\n")}${imports.length > 0 ? "\n\n" : ""}/** Port of the application: ${adapterName} implements it in infrastructure/, and the module binds one to the other */
export abstract class ${portName} {
${signatures.join("\n\n")}
}
`;
}

/** Undefined when the repository cannot be split: a public method without its return type written down */
export function splitRepository(content: string, file: string): RepositorySplit | undefined {
	const project = new Project({ useInMemoryFileSystem: true, skipFileDependencyResolution: true });
	const source = project.createSourceFile("/repository.ts", content);
	const portName = source
		.getClasses()
		.find((cls) => cls.getName()?.endsWith("Repository"))
		?.getName();
	if (!portName) return undefined;
	const { keyword, prefix } = adapterPrefix(source);
	const adapterName = `${prefix}${portName}`;
	const port = portOf(source, portName, adapterName);
	if (!port) return undefined;

	const repository = source.getClassOrThrow(portName);
	repository.rename(adapterName);
	repository.addImplements(portName);
	source.addImportDeclaration({ moduleSpecifier: `./${path.basename(file, ".ts")}`, namedImports: [portName] });
	return {
		port,
		adapter: source.getFullText(),
		portName,
		adapterName,
		adapterFile: `${keyword}-${path.basename(file)}`
	};
}

/** `providers: [UsersRepository]` becomes `{ provide: UsersRepository, useClass: TypeOrmUsersRepository }`, with its import */
export function bindPort(content: string, split: RepositorySplit, adapterSpecifier: string): string {
	const project = new Project({ useInMemoryFileSystem: true, skipFileDependencyResolution: true });
	const source = project.createSourceFile("/module.ts", content);
	let bound = false;
	for (const property of source.getDescendantsOfKind(SyntaxKind.PropertyAssignment)) {
		if (property.getName() !== "providers") continue;
		const list = property.getInitializerIfKind(SyntaxKind.ArrayLiteralExpression);
		const entry = list?.getElements().find((element) => element.getText() === split.portName);
		if (!entry) continue;
		entry.replaceWithText(`{ provide: ${split.portName}, useClass: ${split.adapterName} }`);
		bound = true;
	}
	if (bound) source.addImportDeclaration({ moduleSpecifier: adapterSpecifier, namedImports: [split.adapterName] });
	return source.getFullText();
}
