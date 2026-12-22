import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";

/**
 * Scalar Plugin - adds the Scalar API Reference package
 *
 * The endpoint is part of the src/bootstrap/swagger.ts the swagger plugin generates, since both serve the same document.
 */
@Plugin({
	name: "scalar-api-reference",
	displayName: "Scalar API Reference",
	description: "Scalar API Reference endpoint for the generated OpenAPI document",
	priority: 290,
	dependencies: ["swagger"]
})
export class ScalarApiReferencePlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("scalar-api-reference") ?? false;
	}

	protected onGenerate(): void {
		this.addPkg("@scalar/nestjs-api-reference");
	}
}
