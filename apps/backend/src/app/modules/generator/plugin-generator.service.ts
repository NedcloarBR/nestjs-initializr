import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { ZipArchive } from "archiver";
import { createContext, type GeneratedFile, type PackageDependency, type Script } from "../../common/index.js";
import { DEFAULT_ARCHITECTURE } from "../../constants/architectures.js";
import type { LinterFormatter } from "../../constants/linter-formatters.js";
import { ESM_ONLY_PACKAGES, resolveNodeEngine } from "../../constants/nest-versions.js";
import {
	getCommonPackages,
	getPackageOverrides,
	getPlatformPackages,
	type PackageOverride
} from "../../constants/packages/index.js";
import { APP_ROOT, GENERATED_ROOT } from "../../constants/paths.js";
import { getModuleFormat, getNestVersion, validateCompatibility } from "./core/compatibility.js";
import { resolveSecrets } from "./core/env-secrets.js";
import { transformToEsm } from "./core/esm-transformer.js";
// biome-ignore lint/style/useImportType: Cannot use 'import type' in Dependency Injection
import { PluginExecutor } from "./core/index.js";
import { normalizeLogger } from "./core/logger-selection.js";
import { enableOptionPlugins, validateChoiceRequirements, validateModuleOptions } from "./core/module-options.js";
import {
	getPackageJsonBuildApprovals,
	getPackageJsonOverrides,
	getPackageManagerFiles
} from "./core/package-manager-files.js";
import { getYarnRelease, YARN_RELEASE_STATE } from "./core/yarn-release.js";

import type { MetadataDTO } from "./dtos/metadata.dto.js";

/** Biome is resolved from the backend's dependencies, so it does not depend on the PATH of the process */
const BIOME_BIN = createRequire(import.meta.url).resolve("@biomejs/biome/bin/biome");

/** Exit code of Biome when it ran and some problem is left */
const BIOME_FINDINGS = 1;

/**
 * Main generator service using the plugin system
 *
 * Plugins are auto-registered via @Plugin decorator
 * The plugins to execute are determined by metadata.modules from the frontend
 */
@Injectable()
export class PluginGeneratorService {
	private readonly logger = new Logger(PluginGeneratorService.name);

	public constructor(private readonly executor: PluginExecutor) {}

	/**
	 * Generate a project based on user's metadata
	 *
	 * @param request - Contains user selections from frontend (modules, extras, etc.)
	 */
	public async generate(request: MetadataDTO, debugCleanup = false): Promise<fs.ReadStream | string> {
		// Projects are arranged as feature modules unless the request picks another architecture
		const selection = { ...normalizeLogger(request), architecture: request.architecture ?? DEFAULT_ARCHITECTURE };
		const selectionErrors = [...validateCompatibility(selection), ...validateModuleOptions(selection.moduleOptions)];
		if (selectionErrors.length > 0) {
			throw new BadRequestException(selectionErrors);
		}

		const requirementErrors = validateChoiceRequirements(selection);
		if (requirementErrors.length > 0) {
			throw new BadRequestException(requirementErrors);
		}

		const metadata = enableOptionPlugins(selection);
		const id = this.createId();
		const ctx = createContext(id, metadata);
		const yarnRelease = metadata.packageManager === "yarn" ? await getYarnRelease() : undefined;
		if (yarnRelease) ctx.state.set(YARN_RELEASE_STATE, yarnRelease.version);
		const basePath = this.getPath(id);

		const selectedModules = metadata.modules ?? [];
		this.logger.log(`Generating project with modules: ${selectedModules.join(", ") || "none"}`);

		const result = await this.executor.execute(ctx, selectedModules);

		if (result.invalidSelection) {
			throw new BadRequestException(result.errors);
		}

		if (!result.success) {
			this.logger.error("Generation errors:", result.errors);
			throw new Error(`Generation failed: ${result.errors.join(", ")}`);
		}

		for (const file of result.files) {
			file.content = file.content.replace("//MoreOptions?", "").replace("//MoreOptions_", "");
		}

		const envFile = result.files.find((file) => file.name === ".env");
		if (envFile) {
			const { env, example } = resolveSecrets(envFile.content);
			envFile.content = env;
			result.files.push({ name: ".envexample", path: "", content: example });
		}

		const overrides = getPackageOverrides(
			result.packages.map((pkg) => pkg.name),
			{ nestVersion: getNestVersion(metadata), nodeVersion: metadata.packageJson.nodeVersion }
		);
		const files = [
			...(getModuleFormat(metadata) === "esm" ? transformToEsm(result.files) : result.files),
			...getPackageManagerFiles(metadata.packageManager, overrides, yarnRelease)
		];

		try {
			this.writeFilesToDisk(basePath, files);

			await this.generatePackageJson(
				basePath,
				metadata,
				result.packages,
				result.scripts,
				overrides,
				yarnRelease?.version
			);

			if (!debugCleanup) await this.lintAndFormat(id, metadata.linterFormatter);
		} catch (error) {
			fs.rmSync(basePath, { recursive: true, force: true });
			throw error;
		}

		this.scheduleCleanup(id, debugCleanup);

		if (debugCleanup) return basePath;

		const zipStream = await this.createZipFile(basePath, files, metadata.packageManager);

		return zipStream;
	}

	private writeFilesToDisk(basePath: string, files: GeneratedFile[]): void {
		fs.mkdirSync(basePath, { recursive: true });

		for (const file of files) {
			const dirPath = path.join(basePath, file.path);
			const filePath = path.join(dirPath, file.name);

			fs.mkdirSync(dirPath, { recursive: true });
			const endsLine = file.content === "" || file.content.endsWith("\n") || file.path.startsWith(".yarn");
			fs.writeFileSync(filePath, endsLine ? file.content : `${file.content}\n`, "utf-8");
		}
	}

	private getLockfileName(packageManager: string): string | null {
		switch (packageManager) {
			case "npm":
				return "package-lock.json";
			case "yarn":
				return "yarn.lock";
			case "pnpm":
				return "pnpm-lock.yaml";
			default:
				return null;
		}
	}

	private async generatePackageJson(
		basePath: string,
		metadata: MetadataDTO,
		packages: PackageDependency[],
		scripts: Script[],
		overrides: PackageOverride[],
		yarnVersion?: string
	): Promise<void> {
		const nestVersion = getNestVersion(metadata);
		const target = { nestVersion, nodeVersion: metadata.packageJson.nodeVersion };
		const dependencies: Record<string, string> = {};
		const devDependencies: Record<string, string> = {};

		// Later sources override earlier ones: base -> platform -> plugins -> user's extra packages
		const allPackages = [
			...getCommonPackages(target),
			...getPlatformPackages(metadata.mainType, target),
			...packages,
			...(metadata.extraPackages ?? [])
		];
		for (const pkg of allPackages) {
			(pkg.dev ? devDependencies : dependencies)[pkg.name] = pkg.version;
		}

		const packageJson = {
			name: metadata.packageJson.name,
			version: "1.0.0",
			description: metadata.packageJson.description ?? "",
			private: true,
			...(getModuleFormat(metadata) === "esm" && { type: "module" }),
			packageManager:
				metadata.packageManager === "yarn" && yarnVersion
					? `yarn@${yarnVersion}`
					: this.resolvePackageManager(metadata.packageManager),
			scripts: Object.fromEntries(scripts.map((script) => [script.name, script.command])),
			dependencies: this.sortObject(dependencies),
			devDependencies: this.sortObject(devDependencies),
			...getPackageJsonOverrides(metadata.packageManager, overrides),
			...getPackageJsonBuildApprovals(metadata.packageManager),
			engines: {
				node: resolveNodeEngine(
					nestVersion,
					metadata.packageJson.nodeVersion,
					packages.some((pkg) => ESM_ONLY_PACKAGES.has(pkg.name))
				)
			}
		};

		const lockfileName = this.getLockfileName(metadata.packageManager);
		if (lockfileName) {
			fs.writeFileSync(path.join(basePath, lockfileName), "", "utf-8");
		}

		fs.writeFileSync(path.join(basePath, "package.json"), JSON.stringify(packageJson, null, 2), "utf-8");
	}

	private async createZipFile(
		basePath: string,
		files: GeneratedFile[],
		packageManager: string
	): Promise<fs.ReadStream> {
		const zipPath = path.join(basePath, "project.zip");
		const output = fs.createWriteStream(zipPath);
		const archive = new ZipArchive({ zlib: { level: 9 } });

		archive.pipe(output);

		const folders = new Set(files.map((file) => file.path.split("/")[0]).filter(Boolean));
		for (const folder of folders) {
			archive.directory(path.join(basePath, folder), folder);
		}

		for (const file of files) {
			if (file.path === "") {
				const filePath = path.join(basePath, file.name);
				if (file.name === ".envexample") {
					archive.file(filePath, { name: ".env.example" });
					continue;
				}
				if (fs.existsSync(filePath)) {
					archive.file(filePath, { name: file.name });
				}
			}
		}

		archive.file(path.join(basePath, "package.json"), { name: "package.json" });

		const lockfileName = this.getLockfileName(packageManager);

		if (lockfileName) {
			const lockfilePath = path.join(basePath, lockfileName);

			if (fs.existsSync(lockfilePath)) {
				archive.file(lockfilePath, { name: lockfileName });
			}
		}

		await new Promise<void>((resolve, reject) => {
			output.on("close", resolve);
			output.on("error", reject);
			archive.finalize();
		});

		return fs.createReadStream(zipPath);
	}

	/** Names the directory that is written and later deleted: never take it from the request */
	private createId(): string {
		return randomUUID();
	}

	private getPath(id: string, filePath?: string): string {
		return path.join(GENERATED_ROOT, id, filePath ?? "");
	}

	/**
	 * Generate a configuration file that can be used to recreate the project
	 *
	 * @param metadata - Contains user selections from frontend
	 */
	public async generateConfigFile(metadata: MetadataDTO): Promise<fs.ReadStream> {
		const id = this.createId();
		const basePath = this.getPath(id);
		fs.mkdirSync(basePath, { recursive: true });

		const configPath = path.join(basePath, "nestjs-initializer.json");
		fs.writeFileSync(configPath, JSON.stringify(metadata, null, 2), "utf-8");

		this.scheduleCleanup(id);

		return fs.createReadStream(configPath);
	}

	private scheduleCleanup(id: string, debugCleanup = false): void {
		setTimeout(
			() => {
				const dirPath = this.getPath(id);
				fs.rm(dirPath, { recursive: true }, (err) => {
					if (err) {
						this.logger.error(`Error deleting directory: ${err}`, `Delete:${id}`);
						return;
					}

					this.logger.log("Directory deleted successfully", `Delete:${id}`);
				});
			},
			debugCleanup ? 60_000 : 10_000
		);
	}

	private sortObject(obj: Record<string, string>): Record<string, string> {
		return Object.keys(obj)
			.sort((a, b) => a.localeCompare(b))
			.reduce(
				(acc, key) => {
					acc[key] = obj[key];
					return acc;
				},
				{} as Record<string, string>
			);
	}

	private async lintAndFormat(id: string, linterFormatter?: LinterFormatter): Promise<void> {
		const dirPath = this.getPath(id);
		// Prettier-based projects get Biome's Prettier-compatible output in their style (Prettier defaults plus the
		// generated .prettierrc), so their first `lint` does not flag every file
		const usesPrettier = linterFormatter === "eslint-prettier" || linterFormatter === "oxlint-prettier";
		const configPath = path.join(APP_ROOT, "assets", usesPrettier ? "biome.prettier.json" : "biome.config.json");

		const biomeModuleFile = this.getPath(id, "biome.json");
		const biomeTempModuleFile = this.getPath(id, "biome.json.disabled");

		if (fs.existsSync(biomeModuleFile)) fs.renameSync(biomeModuleFile, biomeTempModuleFile);

		const runBiomeCommand = (args: string[], { tolerateFindings = false } = {}): Promise<void> =>
			new Promise((resolve, reject) => {
				const biome = spawn(process.execPath, [BIOME_BIN, ...args, "--config-path", configPath], { cwd: dirPath });

				biome.stdout?.on("data", (data) => {
					this.logger.log(`[biome ${args[0]} stdout]: ${data.toString().trim()}`);
				});

				biome.stderr?.on("data", (data) => {
					this.logger.error(`[biome ${args[0]} stderr]: ${data.toString().trim()}`);
				});

				biome.on("error", (err) => {
					reject(new Error(`Biome execute error ${args[0]}: ${err.message}`));
				});

				biome.on("close", (code) => {
					if (code === 0 || (tolerateFindings && code === BIOME_FINDINGS)) {
						resolve();
						return;
					}

					reject(new Error(`Biome ${args[0]} exit code: ${code}`));
				});
			});

		// check, not lint: also sorts the imports, which plugins add to files like AppModule in any order
		// A finding it can't fix is for the templates' tests to catch, not a reason to refuse the project
		await runBiomeCommand(["check", "--write", "--formatter-enabled=false"], { tolerateFindings: true });
		await runBiomeCommand(["format", "--write"]);

		if (fs.existsSync(biomeTempModuleFile)) {
			fs.renameSync(biomeTempModuleFile, biomeModuleFile);
		}
	}

	private resolvePackageManager(packageManager: string): string | undefined {
		const versions: Record<string, string> = {
			pnpm: "pnpm@12.30.1",
			yarn: "yarn@4.19.0",
			// npm 10.9's arborist crashes ("edgesOut") on the peer overrides some module combinations need
			npm: "npm@11.21.3"
		};

		return versions[packageManager];
	}
}
