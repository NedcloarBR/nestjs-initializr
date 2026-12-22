import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import {
	isStandardSchema,
	STANDARD_SCHEMA_VALIDATORS,
	type StandardSchemaValidator,
	VALIDATION_PLUGIN
} from "../../../../constants/validators.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { toStandardSchema } from "../../core/standard-schema.js";
import { validationUsage } from "./templates/index.js";

const CLASS_VALIDATOR_PACKAGES = new Set(["class-validator", "class-transformer"]);

/**
 * zod, valibot or arktype in place of class-validator. The templates stay written with class-validator: after every
 * other plugin ran (lowest priority), each validated class becomes a schema of the same name, the route parameters get
 * `{ schema }` and ValidationPipe becomes StandardSchemaValidationPipe
 */
@Plugin({
	name: VALIDATION_PLUGIN,
	displayName: "Validation",
	description: "Validates request data and environment variables with a Standard Schema library",
	priority: 1,
	nestVersions: ["12"]
})
export class ValidationPlugin extends BasePlugin {
	shouldActivate({ metadata }: GeneratorContext): boolean {
		return isStandardSchema(metadata.validator);
	}

	private get library(): StandardSchemaValidator {
		const validator = this.validator;
		if (!isStandardSchema(validator))
			throw new Error(`${validator} is not one of ${STANDARD_SCHEMA_VALIDATORS.join(", ")}`);
		return validator;
	}

	protected onGenerate(): void {
		if (this.library === "valibot") {
			this.addPkg("valibot");
			this.addPkg("@valibot/to-json-schema");
		} else {
			this.addPkg(this.library);
		}
		this.addUsage(validationUsage(this.library, this.hasExtra("validation")));
	}

	protected onAfterGenerate(): void {
		const sources = new Map([...this.ctx.files].map(([path, file]) => [path, file.content]));
		const { changed, usesClassValidator } = toStandardSchema(sources, this.library, {
			wrap: this.hasModule("swagger")
		});
		for (const [path, content] of changed) {
			const file = this.ctx.files.get(path);
			if (file) file.content = content;
		}
		if (usesClassValidator) return;
		const packages = this.ctx.packages.filter((pkg) => !CLASS_VALIDATOR_PACKAGES.has(pkg.name));
		this.ctx.packages.splice(0, this.ctx.packages.length, ...packages);
	}
}
