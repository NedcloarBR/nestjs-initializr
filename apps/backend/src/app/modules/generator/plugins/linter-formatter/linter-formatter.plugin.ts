import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import {
	biomeTemplate,
	eslintPrettierTemplate,
	oxlintPrettierTemplate,
	prettierIgnoreTemplate
} from "./templates/index.js";

/**
 * Linter/Formatter Plugin - Generates linting and formatting configuration
 *
 * Supports two options:
 * - Biome: Fast all-in-one linter and formatter
 * - ESLint + Prettier: Traditional setup with separate tools
 */
@Plugin({
	name: "linter-formatter",
	displayName: "Linter/Formatter",
	description: "Code linting and formatting with Biome or ESLint+Prettier",
	priority: 800 // High priority - runs early for other plugins to depend on
})
export class LinterFormatterPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.linterFormatter !== undefined && ctx.metadata.linterFormatter !== null;
	}

	protected onGenerate(): void {
		if (this.linterFormatter === "biome") {
			this.setupBiome();
		}

		if (this.linterFormatter === "eslint-prettier") {
			this.setupEslintPrettier();
		}

		if (this.linterFormatter === "oxlint-prettier") {
			this.setupOxlintPrettier();
		}
	}

	private setupBiome(): void {
		this.createFile(biomeTemplate.config.name, biomeTemplate.config.path, biomeTemplate.config.content);

		this.addDevPkg("@biomejs/biome");
		this.addDevPkg("@nedcloarbr/biome-config");

		for (const script of biomeTemplate.scripts) {
			this.addScript(script.name, script.command);
		}
	}

	private setupEslintPrettier(): void {
		this.createFile(
			eslintPrettierTemplate.prettierrc.name,
			eslintPrettierTemplate.prettierrc.path,
			eslintPrettierTemplate.prettierrc.content
		);
		this.createFile(
			eslintPrettierTemplate.eslintConfig.name,
			eslintPrettierTemplate.eslintConfig.path,
			eslintPrettierTemplate.eslintConfig.content.replace(
				"sourceType: 'commonjs'",
				`sourceType: '${this.isEsm ? "module" : "commonjs"}'`
			)
		);

		this.createFile(prettierIgnoreTemplate.name, prettierIgnoreTemplate.path, prettierIgnoreTemplate.content);

		this.addDevPkg("@eslint/eslintrc");
		this.addDevPkg("@eslint/js");
		this.addDevPkg("eslint");
		this.addDevPkg("eslint-config-prettier");
		this.addDevPkg("eslint-plugin-prettier");
		this.addDevPkg("prettier");
		this.addDevPkg("typescript-eslint");

		for (const script of eslintPrettierTemplate.scripts) {
			this.addScript(script.name, script.command);
		}
	}

	private setupOxlintPrettier(): void {
		const { oxlintrc, prettierrc, scripts } = oxlintPrettierTemplate;
		this.createFile(oxlintrc.name, oxlintrc.path, oxlintrc.content);
		this.createFile(prettierrc.name, prettierrc.path, prettierrc.content);

		this.createFile(prettierIgnoreTemplate.name, prettierIgnoreTemplate.path, prettierIgnoreTemplate.content);

		this.addDevPkg("oxlint");
		this.addDevPkg("oxlint-tsgolint");
		this.addDevPkg("prettier");

		for (const script of scripts) {
			this.addScript(script.name, script.command);
		}
	}
}
