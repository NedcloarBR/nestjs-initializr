import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { I18N_HEADER_LANGUAGE_STATE } from "../i18n/templates/index.js";
import { SWAGGER_AUTH_SCHEMES, type SwaggerAuthScheme, swaggerTemplates } from "./templates/index.js";

/**
 * Swagger Plugin - OpenAPI documentation with @nestjs/swagger
 *
 * This plugin creates src/lib/swagger.ts and calls it from main.ts, serving the UI, JSON and YAML documents.
 * With scalar-api-reference selected, the same file also serves the Scalar API Reference.
 */
@Plugin({
	name: "swagger",
	displayName: "Swagger",
	description: "OpenAPI documentation with ui, json and yaml endpoints",
	// Runs before the extras: each one is inserted right after the port line, so they end up registered before the docs
	priority: 300,
	options: {
		extensions: {
			multiple: true,
			optional: true,
			enablesPlugins: { prefix: "" },
			values: ["scalar-api-reference"],
			default: []
		},
		auth: { multiple: true, optional: true, values: SWAGGER_AUTH_SCHEMES, default: [] }
	}
})
export class SwaggerPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("swagger") ?? false;
	}

	protected onGenerate(): void {
		const { setup, mainImport, mainSetup } = swaggerTemplates({
			mainType: this.mainType,
			projectName: this.projectName,
			withConfig: this.withConfig,
			i18nLanguage: this.getState<string>(I18N_HEADER_LANGUAGE_STATE),
			auth: this.getOption<SwaggerAuthScheme[]>("auth"),
			withScalar: this.hasModule("scalar-api-reference")
		});

		this.createFile(setup.name, setup.path, setup.content);
		this.replaceInFile("src", "main.ts", mainImport.replacer, mainImport.content);
		this.replaceInFile("src", "main.ts", mainSetup.replacer, mainSetup.content);

		this.addPkg("@nestjs/swagger");
		if (this.isFastify) {
			this.addPkg("@fastify/static");
		}
	}
}
