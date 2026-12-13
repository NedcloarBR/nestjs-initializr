import { Injectable, Logger } from "@nestjs/common";
import { Node, Project, SyntaxKind } from "ts-morph";
import type {
	FileUpdate,
	GeneratedFile,
	GeneratorContext,
	IGeneratorPlugin,
	PackageDependency,
	PluginConstants,
	PluginResult,
	Script
} from "../../../common/interfaces/index.js";
import { getNestVersion } from "./compatibility.js";
// biome-ignore lint/style/useImportType: Cannot use 'import type' in Dependency Injection
import { PluginContainer } from "./plugin-container.js";
import { APP_MODULE_FILE, relativeImport } from "./project-layout.js";

export interface ExecutionResult {
	files: GeneratedFile[];
	packages: PackageDependency[];
	scripts: Script[];
	success: boolean;
	errors: string[];
	/** True when generation was rejected because of the user's selection (not an internal failure) */
	invalidSelection?: boolean;
}

/**
 * Executes plugins and aggregates their results
 * Similar to NestJS middleware/interceptor execution
 */
@Injectable()
export class PluginExecutor {
	private readonly logger = new Logger(PluginExecutor.name);

	public constructor(private readonly container: PluginContainer) {}

	/**
	 * Execute plugins for the given module names
	 */

	// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: Function is complex but well-structured for its purpose
	public async execute(ctx: GeneratorContext, moduleNames: string[]): Promise<ExecutionResult> {
		const errors: string[] = [];
		const allResults: PluginResult[] = [];
		const startTime = Date.now();

		this.logger.log(`🚀 Starting generation for project "${ctx.metadata.packageJson.name}"`);
		this.logger.debug(`Selected modules: ${moduleNames.join(", ") || "none"}`);

		const allPlugins = this.container.getAll();
		this.logger.debug(`Total registered plugins: ${allPlugins.length}`);

		const activePlugins = allPlugins.filter((plugin) => {
			const meta = this.container.getMetadataForInstance(plugin);
			if (!meta) return false;

			const alwaysActive = plugin.shouldActivate?.(ctx) === true;
			if (alwaysActive) return true;

			const isSelected = moduleNames.includes(meta.name);
			if (!isSelected) return false;

			return plugin.shouldActivate?.(ctx) !== false;
		});

		const depErrors = this.validateActivePlugins(activePlugins, moduleNames, ctx);
		if (depErrors.length > 0) {
			this.logger.warn(`❌ Plugin validation failed: ${depErrors.join(", ")}`);
			return { ...this.emptyResult(depErrors), invalidSelection: true };
		}

		const pluginNames = activePlugins.map((p) => this.getPluginDisplayName(p));
		this.logger.log(`📦 Active plugins (${activePlugins.length}): ${pluginNames.join(", ")}`);

		this.logger.debug("⏳ Running beforeGenerate hooks...");
		for (const plugin of activePlugins) {
			try {
				await plugin.beforeGenerate?.(ctx);
			} catch (error) {
				const name = this.getPluginName(plugin);
				this.logger.error(`❌ [${name}] beforeGenerate failed: ${error}`);
				errors.push(`[${name}] beforeGenerate failed: ${error}`);
			}
		}

		if (errors.length > 0) {
			return this.emptyResult(errors);
		}

		this.logger.debug("⚙️  Running generate methods...");
		for (const plugin of activePlugins) {
			try {
				const pluginStart = Date.now();
				const result = await plugin.generate(ctx);
				const pluginDuration = Date.now() - pluginStart;
				allResults.push(result);

				const name = this.getPluginDisplayName(plugin);
				const stats = this.getResultStats(result);
				this.logger.log(`  ✅ ${name} (${pluginDuration}ms) → ${stats}`);

				for (const file of result.files) {
					const key = `${file.path}/${file.name}`;
					ctx.files.set(key, file);
				}

				for (const pkg of result.packages) {
					if (!ctx.packages.some((p) => p.name === pkg.name)) {
						ctx.packages.push(pkg);
					}
				}

				for (const script of result.scripts) {
					if (!ctx.scripts.some((s) => s.name === script.name)) {
						ctx.scripts.push(script);
					}
				}

				for (const constants of [result.constants ?? []].flat()) this.injectConstants(ctx, constants);
			} catch (error) {
				const name = this.getPluginName(plugin);
				this.logger.error(`  ❌ [${name}] generate failed: ${error}`);
				errors.push(`[${name}] generate failed: ${error}`);
			}
		}

		if (errors.length > 0) {
			return this.emptyResult(errors);
		}

		this.logger.debug("📝 Processing file updates...");
		for (const result of allResults) {
			try {
				this.processFileUpdates(ctx, result.fileUpdates);
			} catch (error) {
				this.logger.error(`❌ File update failed: ${error}`);
				errors.push(`File update failed: ${error}`);
			}
		}

		this.logger.debug("⏳ Running afterGenerate hooks...");
		for (const plugin of activePlugins) {
			try {
				await plugin.afterGenerate?.(ctx);
			} catch (error) {
				const name = this.getPluginName(plugin);
				this.logger.error(`❌ [${name}] afterGenerate failed: ${error}`);
				errors.push(`[${name}] afterGenerate failed: ${error}`);
			}
		}

		const totalDuration = Date.now() - startTime;
		const totalFiles = ctx.files.size;
		const totalPackages = ctx.packages.length;
		const totalScripts = ctx.scripts.length;

		if (errors.length === 0) {
			this.logger.log(
				`✨ Generation complete in ${totalDuration}ms → ${totalFiles} files, ${totalPackages} packages, ${totalScripts} scripts`
			);
		}

		if (errors.length > 0) {
			this.logger.error(`❌ Generation failed with ${errors.length} error(s) after ${totalDuration}ms`);
		}

		return {
			files: Array.from(ctx.files.values()),
			packages: ctx.packages,
			scripts: ctx.scripts,
			success: errors.length === 0,
			errors
		};
	}

	// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: Function is complex but necessary for validating plugin dependencies and conflicts
	private validateActivePlugins(
		activePlugins: IGeneratorPlugin[],
		moduleNames: string[],
		ctx: GeneratorContext
	): string[] {
		const errors: string[] = [];
		const activeNames = new Set(activePlugins.map((p) => this.getPluginName(p)));
		const nestVersion = getNestVersion(ctx.metadata);

		for (const plugin of activePlugins) {
			const metadata = this.container.getMetadataForInstance(plugin);
			if (!metadata) continue;

			if (metadata.nestVersions && !metadata.nestVersions.includes(nestVersion)) {
				errors.push(`Plugin "${metadata.name}" does not support NestJS ${nestVersion}`);
			}

			const { nodeVersion } = ctx.metadata.packageJson;
			if (metadata.nodeVersions && !metadata.nodeVersions.includes(nodeVersion)) {
				errors.push(`Plugin "${metadata.name}" does not support Node.js ${nodeVersion}`);
			}

			for (const dep of metadata.dependencies || []) {
				if (!(activeNames.has(dep) || moduleNames.includes(dep))) {
					errors.push(`Plugin "${metadata.name}" requires "${dep}" to be enabled`);
				}
			}

			for (const conflict of metadata.conflicts || []) {
				if (activeNames.has(conflict) || moduleNames.includes(conflict)) {
					errors.push(`Plugin "${metadata.name}" conflicts with "${conflict}"`);
				}
			}
		}

		return errors;
	}

	private processFileUpdates(ctx: GeneratorContext, updates: FileUpdate[]): void {
		for (const update of updates) {
			const key = `${update.filePath}/${update.fileName}`;
			const file = ctx.files.get(key);

			if (!file) continue;

			switch (update.action) {
				case "append":
					file.content = `${file.content}\n${update.content}`;
					break;

				case "prepend":
					file.content = `${update.content}\n${file.content}`;
					break;

				case "replace":
					if (update.searchPattern) {
						file.content = file.content.replace(update.searchPattern, update.content);
					}
					break;

				case "insert-after":
					if (update.searchPattern) {
						file.content = file.content.replace(update.searchPattern, `$&\n${update.content}`);
					}
					break;

				case "insert-before":
					if (update.searchPattern) {
						file.content = file.content.replace(update.searchPattern, `${update.content}\n$&`);
					}
					break;
			}
		}
	}

	private getPluginName(plugin: IGeneratorPlugin): string {
		return this.container.getMetadataForInstance(plugin)?.name || "unknown";
	}

	private getPluginDisplayName(plugin: IGeneratorPlugin): string {
		const meta = this.container.getMetadataForInstance(plugin);
		return meta?.displayName || meta?.name || "unknown";
	}

	private getResultStats(result: PluginResult): string {
		const parts: string[] = [];
		if (result.files.length > 0) parts.push(`${result.files.length} file(s)`);
		if (result.packages.length > 0) parts.push(`${result.packages.length} pkg(s)`);
		if (result.scripts.length > 0) parts.push(`${result.scripts.length} script(s)`);
		if (result.fileUpdates.length > 0) parts.push(`${result.fileUpdates.length} update(s)`);
		return parts.length > 0 ? parts.join(", ") : "no changes";
	}

	private emptyResult(errors: string[]): ExecutionResult {
		return {
			files: [],
			packages: [],
			scripts: [],
			success: false,
			errors
		};
	}

	/** Adds the module to the imports of AppModule (or of `importIn`), with its import declaration */
	private injectConstants(ctx: GeneratorContext, constants: PluginConstants): void {
		const moduleToInject = constants.importArray ?? constants.import;
		if (!moduleToInject) return;
		const target = constants.importIn ?? APP_MODULE_FILE;
		const importFile = ctx.files.get(target);
		if (!importFile) return;
		const specifier = constants.from ? relativeImport(target, constants.from) : constants.package;
		const declaration = constants.import && specifier ? { name: constants.import, specifier } : undefined;
		importFile.content = this.injectModuleIntoDecorator(importFile.content, moduleToInject, declaration);
		for (const { name, from } of constants.uses ?? []) {
			importFile.content = this.addNamedImport(importFile.content, name, relativeImport(target, from));
		}
	}

	private addNamedImport(fileContent: string, name: string, specifier: string): string {
		const project = new Project({ useInMemoryFileSystem: true });
		const sourceFile = project.createSourceFile("temp.module.ts", fileContent, { overwrite: true });
		const existing = sourceFile.getImportDeclaration(specifier);
		if (!existing) sourceFile.addImportDeclaration({ moduleSpecifier: specifier, namedImports: [name] });
		else if (!existing.getNamedImports().some((named) => named.getName() === name)) existing.addNamedImport(name);
		return sourceFile.getFullText();
	}

	// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: <>
	private injectModuleIntoDecorator(
		fileContent: string,
		moduleName: string,
		declaration?: { name: string; specifier: string }
	): string {
		const project = new Project({
			useInMemoryFileSystem: true
		});

		const sourceFile = project.createSourceFile("temp.module.ts", fileContent, { overwrite: true });

		if (declaration) {
			const existingImport = sourceFile
				.getImportDeclarations()
				.find((d) => d.getModuleSpecifierValue() === declaration.specifier);

			if (existingImport) {
				const alreadyImported = existingImport.getNamedImports().some((n) => n.getName() === declaration.name);
				if (!alreadyImported) existingImport.addNamedImport(declaration.name);
			} else {
				sourceFile.addImportDeclaration({ moduleSpecifier: declaration.specifier, namedImports: [declaration.name] });
			}
		}

		const moduleDecorator = sourceFile.getDescendantsOfKind(SyntaxKind.Decorator).find((d) => {
			const expression = d.getExpression();

			if (!Node.isCallExpression(expression)) {
				return false;
			}

			const identifier = expression.getExpression();

			return identifier.getText() === "Module";
		});

		if (!moduleDecorator) {
			return sourceFile.getFullText();
		}

		const callExpression = moduleDecorator.getExpression();

		if (!Node.isCallExpression(callExpression)) {
			return sourceFile.getFullText();
		}

		const arg = callExpression.getArguments()[0];

		if (!Node.isObjectLiteralExpression(arg)) {
			return sourceFile.getFullText();
		}

		const objectLiteral = arg;

		const importsProp = objectLiteral
			.getProperties()
			.find((p) => Node.isPropertyAssignment(p) && p.getName() === "imports");

		if (!importsProp) {
			objectLiteral.addPropertyAssignment({
				name: "imports",
				initializer: `[${moduleName}]`
			});
		} else {
			const arrayLiteral = importsProp.getFirstDescendantByKind(SyntaxKind.ArrayLiteralExpression);

			if (!arrayLiteral) {
				return sourceFile.getFullText();
			}

			const alreadyExists = arrayLiteral.getElements().some((el) => el.getText() === moduleName);

			if (!alreadyExists) {
				arrayLiteral.addElement(moduleName);
			}
		}

		return sourceFile.getFullText();
	}
}
