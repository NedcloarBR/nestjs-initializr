/** How request bodies, queries and environment variables are validated */
export const VALIDATORS = ["class-validator", "zod", "valibot", "arktype"] as const;
export type Validator = (typeof VALIDATORS)[number];

/** Libraries of the Standard Schema interface, which NestJS 12 validates and documents by itself */
export const STANDARD_SCHEMA_VALIDATORS = ["zod", "valibot", "arktype"] as const satisfies readonly Validator[];
export type StandardSchemaValidator = (typeof STANDARD_SCHEMA_VALIDATORS)[number];

export const DEFAULT_VALIDATOR: Validator = "class-validator";

/** Name of the plugin that turns the generated classes into schemas */
export const VALIDATION_PLUGIN = "validation";

export const isStandardSchema = (validator: Validator | undefined): validator is StandardSchemaValidator =>
	(STANDARD_SCHEMA_VALIDATORS as readonly string[]).includes(validator ?? "");
