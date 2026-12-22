import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { API_DOCS_STATE, type ApiDocsContribution, documentController } from "../../core/api-docs.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { I18N_HEADER_LANGUAGE_STATE } from "../i18n/templates/index.js";
import { authBuilders, SWAGGER_AUTH_SCHEMES, type SwaggerAuthScheme, swaggerStep } from "./templates/index.js";

/**
 * Swagger Plugin - OpenAPI documentation with @nestjs/swagger
 *
 * This plugin creates src/bootstrap/swagger.ts and calls it from main.ts, serving the UI, JSON and YAML documents.
 * With scalar-api-reference selected, the same file also serves the Scalar API Reference.
 */
@Plugin({
	name: "swagger",
	displayName: "Swagger",
	description: "OpenAPI documentation with ui, json and yaml endpoints",
	// After every plugin that writes controllers or declares something to document
	priority: 20,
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
		const step = swaggerStep({
			mainType: this.mainType,
			projectName: this.projectName,
			i18nLanguage: this.getState<string>(I18N_HEADER_LANGUAGE_STATE),
			builders: [
				...authBuilders(this.getOption<SwaggerAuthScheme[]>("auth")),
				...this.contributions.flatMap(({ builder }) => builder ?? [])
			],
			withScalar: this.hasModule("scalar-api-reference")
		});

		this.addBootstrapStep(step);

		// Reads DTOs, validations, answers and comments while compiling, so new routes are documented without decorators
		this.addCompilerPlugin("@nestjs/swagger", { classValidatorShim: true, introspectComments: true });
		this.addPkg("@nestjs/swagger");
		if (this.isFastify) {
			this.addPkg("@fastify/static");
		}
	}

	protected onAfterGenerate(): void {
		const rules = this.contributions.flatMap((contribution) => contribution.rules ?? []);
		for (const [path, file] of this.ctx.files) {
			if (path.endsWith(".controller.ts")) file.content = documentController(file.content, path, rules);
		}
	}

	private get contributions(): ApiDocsContribution[] {
		return this.getState<ApiDocsContribution[]>(API_DOCS_STATE) ?? [];
	}
}
