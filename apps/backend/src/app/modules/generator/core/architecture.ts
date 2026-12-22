import path from "node:path/posix";
import { Project, type SourceFile } from "ts-morph";
import type { Architecture } from "../../../constants/architectures.js";
import { bindPort, type RepositorySplit, splitRepository } from "./architecture-ports.js";

/**
 * Templates write every module flat in src/modules/<name>. The chosen architecture moves each file by its role, which
 * comes from the Nest naming convention (`*.controller.ts`, `dto/`), and rewrites every import that pointed at it
 */

type Role =
	| "controller"
	| "command"
	| "dto"
	| "guard"
	| "interceptor"
	| "filter"
	| "middleware"
	| "service"
	| "handler"
	| "mail"
	| "entity"
	| "model"
	| "repository"
	| "store"
	| "provider";

/** Suffix of the file name (`.controller.ts`) or first folder (`dto/`) → role */
const SUFFIX_ROLES: Record<string, Role> = {
	controller: "controller",
	gateway: "controller",
	page: "controller",
	command: "command",
	autocomplete: "command",
	dto: "dto",
	guard: "guard",
	interceptor: "interceptor",
	filter: "filter",
	middleware: "middleware",
	service: "service",
	handler: "handler",
	processor: "handler",
	job: "handler",
	workflow: "handler",
	seeder: "handler",
	mail: "mail",
	entity: "entity",
	schema: "model",
	model: "model",
	repository: "repository",
	store: "store",
	storage: "store",
	provider: "provider",
	transport: "provider",
	loader: "provider",
	webhook: "provider",
	logger: "provider"
};

const FOLDER_ROLES: Record<string, Role> = { dto: "dto", mails: "mail", commands: "command" };

/** Feature modules: the folder of each role inside its module */
const FEATURE_FOLDERS: Record<Role, string> = {
	controller: "controllers",
	command: "commands",
	dto: "dto",
	guard: "guards",
	interceptor: "interceptors",
	filter: "filters",
	middleware: "middleware",
	service: "services",
	handler: "handlers",
	mail: "mails",
	entity: "entities",
	model: "entities",
	repository: "repositories",
	store: "stores",
	provider: "providers"
};

type LayeredArchitecture = Exclude<Architecture, "feature">;

/** Hexagonal and Clean: the layers are at the top of src, and each feature has its folder in every layer */
const LAYERS: Record<LayeredArchitecture, Record<Role, string>> = {
	hexagonal: {
		controller: "adapters/inbound/{feature}",
		command: "adapters/inbound/{feature}/commands",
		dto: "adapters/inbound/{feature}/dto",
		guard: "adapters/inbound/{feature}",
		interceptor: "adapters/inbound/{feature}",
		filter: "adapters/inbound/{feature}",
		middleware: "adapters/inbound/{feature}",
		service: "core/application/{feature}",
		handler: "core/application/{feature}",
		mail: "core/application/{feature}/mails",
		entity: "core/domain/{feature}",
		model: "adapters/outbound/{feature}",
		repository: "adapters/outbound/{feature}",
		store: "adapters/outbound/{feature}",
		provider: "adapters/outbound/{feature}"
	},
	clean: {
		controller: "presentation/{feature}",
		command: "presentation/{feature}/commands",
		dto: "presentation/{feature}/dto",
		guard: "presentation/{feature}",
		interceptor: "presentation/{feature}",
		filter: "presentation/{feature}",
		middleware: "presentation/{feature}",
		service: "application/{feature}",
		handler: "application/{feature}",
		mail: "application/{feature}/mails",
		entity: "domain/{feature}",
		model: "infrastructure/{feature}",
		repository: "infrastructure/{feature}",
		store: "infrastructure/{feature}",
		provider: "infrastructure/{feature}"
	}
};

/** Where the ports of the repositories go: the domain, which only knows them */
const PORT_FOLDERS: Record<LayeredArchitecture, string> = {
	hexagonal: "core/domain/{feature}",
	clean: "domain/{feature}"
};

/** Where the modules that serve the whole application go, as they are */
const INFRASTRUCTURE_ROOTS: Record<LayeredArchitecture, string> = {
	hexagonal: "adapters/outbound",
	clean: "infrastructure"
};

/** Below this many files a module stays flat in Feature modules: a folder per file would only add noise */
export const MIN_FILES_FOR_LAYOUT = 6;

/** Modules that are infrastructure of the whole application, not features */
const INFRASTRUCTURE_MODULES = new Set([
	"context",
	"health",
	"idempotency",
	"locks",
	"logger",
	"mail",
	"observe",
	"outbox",
	"queue",
	"resilience",
	"sentry",
	"static",
	"telemetry",
	"throttler"
]);

/** Folders the layered architectures move, also in the scripts and configs that name them */
const TOP_FOLDERS: Record<Architecture, [from: string, to: string][]> = {
	feature: [],
	hexagonal: [
		["src/database/", "src/adapters/outbound/database/"],
		["src/common/", "src/shared/"]
	],
	clean: [
		["src/database/", "src/infrastructure/database/"],
		["src/common/", "src/shared/"]
	]
};

const layerOf = (folder: string, feature: string) => folder.replace("{feature}", feature);

const MODULE_PATH = /^\/src\/modules\/([^/]+)\/(.+)$/;

/** An entity mapped by an ORM is a model of the database, which belongs to infrastructure; the domain keeps plain types */
const ORM_IMPORTS =
	/from "(typeorm|@nestjs\/typeorm|sequelize-typescript|@nestjs\/mongoose|mongoose|drizzle-orm[^"]*)"/;

function roleOf(inside: string, content: string): { role: Role; rest: string } | undefined {
	const [first, ...others] = inside.split("/");
	const folderRole = others.length > 0 ? FOLDER_ROLES[first] : undefined;
	if (folderRole) return { role: folderRole, rest: others.join("/") };
	if (others.length > 0) return undefined;
	const suffix = /\.([a-z-]+)\.ts$/.exec(first)?.[1];
	const role = suffix ? SUFFIX_ROLES[suffix] : undefined;
	if (role === "entity" && ORM_IMPORTS.test(content)) return { role: "model", rest: first };
	return role ? { role, rest: first } : undefined;
}

function moduleSizes(paths: readonly string[]): Map<string, number> {
	const sizes = new Map<string, number>();
	for (const file of paths) {
		const name = MODULE_PATH.exec(file)?.[1];
		if (name) sizes.set(name, (sizes.get(name) ?? 0) + 1);
	}
	return sizes;
}

interface ModuleFile {
	name: string;
	inside: string;
	content: string;
	size: number;
}

/**
 * Where a file of src/modules goes. Feature modules: a folder per role inside the module, when it is big enough.
 * Hexagonal and Clean: the folder of the feature inside its layer; the module and what has no role stay in src/modules,
 * the composition root that binds ports to adapters, and infrastructure modules move as they are
 */
function moduleTarget({ name, inside, content, size }: ModuleFile, architecture: Architecture): string {
	if (architecture === "feature") {
		const role = size >= MIN_FILES_FOR_LAYOUT ? roleOf(inside, content) : undefined;
		return role ? `/src/modules/${name}/${FEATURE_FOLDERS[role.role]}/${role.rest}` : `/src/modules/${name}/${inside}`;
	}
	if (INFRASTRUCTURE_MODULES.has(name)) return `/src/${INFRASTRUCTURE_ROOTS[architecture]}/${name}/${inside}`;
	const role = roleOf(inside, content);
	return role
		? `/src/${layerOf(LAYERS[architecture][role.role], name)}/${role.rest}`
		: `/src/modules/${name}/${inside}`;
}

function topFolderTarget(file: string, architecture: Architecture): string | undefined {
	const folder = TOP_FOLDERS[architecture].find(([from]) => file.startsWith(`/${from}`));
	return folder ? `/${folder[1]}${file.slice(folder[0].length + 1)}` : undefined;
}

/** New path of every file that moves, by old path (`/src/...`) */
export function plannedMoves(contents: ReadonlyMap<string, string>, architecture: Architecture): Map<string, string> {
	const sizes = moduleSizes([...contents.keys()]);
	const moves = new Map<string, string>();
	for (const [file, content] of contents) {
		const match = MODULE_PATH.exec(file);
		const target = match
			? moduleTarget({ name: match[1], inside: match[2], content, size: sizes.get(match[1]) ?? 0 }, architecture)
			: topFolderTarget(file, architecture);
		if (target && target !== file) moves.set(file, target);
	}
	return moves;
}

const TS_EXTENSIONS = [".ts", "/index.ts"];

/** The file an import points at, from the file that has it, without moving anything yet */
function resolveImport(from: string, specifier: string, existing: ReadonlySet<string>): string | undefined {
	const bare = specifier.startsWith("@/")
		? `/src/${specifier.slice(2)}`
		: specifier.startsWith(".")
			? path.join(path.dirname(from), specifier)
			: undefined;
	if (!bare) return undefined;
	const stripped = bare.replace(/\.js$/, "");
	return [stripped, ...TS_EXTENSIONS.map((extension) => `${stripped}${extension}`)].find((file) => existing.has(file));
}

/** Import of `target` from `from`, in the style of the original: `@/` stays `@/`, relative stays relative */
function specifierFor(from: string, target: string, original: string): string {
	const withoutExtension = target.replace(/\/index\.ts$/, "").replace(/\.ts$/, "");
	const extension = original.endsWith(".js") ? ".js" : "";
	if (original.startsWith("@/")) return `@/${withoutExtension.slice("/src/".length)}${extension}`;
	const relative = path.relative(path.dirname(from), withoutExtension);
	// The folder of the importing file itself: its index, which the ES modules output can resolve
	if (relative === "") return `./index${extension}`;
	return `${relative.startsWith(".") ? relative : `./${relative}`}${extension}`;
}

interface ImportRewrite {
	oldPath: string;
	newPath: string;
	moves: ReadonlyMap<string, string>;
	existing: ReadonlySet<string>;
}

function rewriteImports(source: SourceFile, { oldPath, newPath, moves, existing }: ImportRewrite) {
	const declarations = [...source.getImportDeclarations(), ...source.getExportDeclarations()];
	for (const declaration of declarations) {
		const specifier = declaration.getModuleSpecifierValue();
		if (!specifier) continue;
		const target = resolveImport(oldPath, specifier, existing);
		if (!target) continue;
		const movedTarget = moves.get(target) ?? target;
		if (movedTarget === target && newPath === oldPath) continue;
		declaration.setModuleSpecifier(specifierFor(newPath, movedTarget, specifier));
	}
}

/**
 * Moves the files and rewrites the imports of every TypeScript file, the `@/...` paths of the Markdown snippets and,
 * for Clean Architecture, the folders named in scripts and configs. Returns the new contents by path
 */
export function applyArchitecture(
	contents: ReadonlyMap<string, string>,
	architecture: Architecture
): Map<string, string> {
	const moves = plannedMoves(contents, architecture);
	if (moves.size === 0) return new Map(contents);
	const ports =
		architecture === "feature" ? new Map<string, PlannedPort>() : plannedPorts(contents, moves, architecture);
	const existing = new Set(contents.keys());
	const project = new Project({ useInMemoryFileSystem: true, skipFileDependencyResolution: true });
	const result = new Map<string, string>();
	const rewrite = (file: string, content: string, target: string) => {
		const source = project.createSourceFile(`/project${target}`, content, { overwrite: true });
		rewriteImports(source, { oldPath: file, newPath: target, moves, existing });
		return source.getFullText();
	};

	for (const [file, content] of contents) {
		const target = moves.get(file) ?? file;
		const port = ports.get(file);
		if (port) {
			result.set(target, rewrite(file, port.split.port, target));
			result.set(port.adapterPath, rewrite(file, port.split.adapter, port.adapterPath));
		} else if (file.endsWith(".ts")) {
			const text = rewrite(file, content, target);
			// Configs at the root (drizzle.config.ts) name the folders in strings, not in imports
			result.set(target, file.startsWith("/src/") ? text : renameTopFolders(text, architecture));
		} else {
			result.set(target, rewriteText(content, moves, architecture));
		}
	}
	for (const port of ports.values()) bindPorts(result, port);
	return result;
}

interface PlannedPort {
	feature: string;
	split: RepositorySplit;
	adapterPath: string;
}

/** Repositories of features that become a port in the domain (moves points there) and an adapter beside the old place */
function plannedPorts(
	contents: ReadonlyMap<string, string>,
	moves: Map<string, string>,
	architecture: LayeredArchitecture
): Map<string, PlannedPort> {
	const ports = new Map<string, PlannedPort>();
	for (const [file, target] of moves) {
		const feature = /^\/src\/modules\/([^/]+)\/[^/]+\.repository\.ts$/.exec(file)?.[1];
		if (!feature || INFRASTRUCTURE_MODULES.has(feature)) continue;
		const split = splitRepository(contents.get(file) ?? "", file);
		if (!split) continue;
		moves.set(file, `/src/${layerOf(PORT_FOLDERS[architecture], feature)}/${path.basename(file)}`);
		ports.set(file, { feature, split, adapterPath: `${path.dirname(target)}/${split.adapterFile}` });
	}
	return ports;
}

/** The module of the feature binds the port to its adapter */
function bindPorts(result: Map<string, string>, { feature, split, adapterPath }: PlannedPort): void {
	for (const [file, content] of result) {
		if (!(file.startsWith(`/src/modules/${feature}/`) && file.endsWith(".module.ts"))) continue;
		result.set(file, bindPort(content, split, specifierFor(file, adapterPath, "./")));
	}
}

/** The folders a layered architecture moves, as scripts and configs name them: also dist/ and nest-cli globs */
export function renameTopFolders(text: string, architecture: Architecture): string {
	let renamed = text;
	for (const [from, to] of TOP_FOLDERS[architecture]) {
		renamed = renamed
			.replaceAll(from, to)
			.replaceAll(from.replace(/^src\//, "dist/"), to.replace(/^src\//, "dist/"))
			.replaceAll(`"${from.slice("src/".length)}`, `"${to.slice("src/".length)}`);
	}
	return renamed;
}

/** `@/modules/mail/mail.service` in the README snippets, and the folders of the layered architectures */
function rewriteText(content: string, moves: Map<string, string>, architecture: Architecture): string {
	let text = content;
	for (const [from, to] of moves) {
		const alias = (file: string) => `@/${file.slice("/src/".length).replace(/\.ts$/, "")}`;
		text = text.replaceAll(`"${alias(from)}"`, `"${alias(to)}"`);
	}
	return renameTopFolders(text, architecture);
}
