import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { isStandardSchema } from "../../../../constants/validators.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { compressionStep, gracefulShutdownStep, securityStep, validationStep } from "./templates/index.js";

/**
 * Extra Plugin - `src/bootstrap` setup for the extras (cors, helmet, compression, validation)
 *
 * - CORS and Helmet: setupSecurity, shared with the CSRF protection of the authentication module
 * - Compression: setupCompression (fastify or express variant)
 * - Validation: setupValidation, a global ValidationPipe (class-validator) or StandardSchemaValidationPipe
 * - Graceful shutdown: gracefulShutdown, so SIGTERM runs the shutdown hooks of the modules
 */
@Plugin({
	name: "extra",
	displayName: "Extras",
	description: "Additional configurations for CORS, Helmet, Compression, Validation and graceful shutdown",
	priority: 100
})
export class ExtraPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		const extras = ctx.metadata.extras ?? [];
		return extras.length > 0;
	}

	protected onGenerate(): void {
		if (this.hasExtra("helmet") || this.hasExtra("cors")) this.setupSecurity();
		if (this.hasExtra("compression")) this.setupCompression();
		if (this.hasExtra("validation")) this.setupValidation();
		if (this.hasExtra("graceful-shutdown")) this.addBootstrapStep(gracefulShutdownStep(this.mainType));
	}

	private setupSecurity(): void {
		this.addBootstrapStep(
			securityStep({
				mainType: this.mainType,
				helmet: this.hasExtra("helmet"),
				cors: this.hasExtra("cors"),
				csrf: this.hasModule("authentication"),
				withScalar: this.hasModule("scalar-api-reference")
			})
		);
		if (this.hasExtra("helmet")) this.addPkg(this.isFastify ? "@fastify/helmet" : "helmet");
	}

	private setupCompression(): void {
		this.addBootstrapStep(compressionStep(this.mainType));

		if (this.isFastify) {
			this.addPkg("@fastify/compress");
		} else {
			this.addPkg("compression");
			this.addDevPkg("@types/compression");
		}
	}

	private setupValidation(): void {
		const standardSchema = isStandardSchema(this.validator);
		this.addBootstrapStep(validationStep(this.mainType, standardSchema));
		if (standardSchema) return;
		this.addPkg("class-validator");
		this.addPkg("class-transformer");
	}
}
