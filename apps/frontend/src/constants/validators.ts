export const validators = ["class-validator", "zod", "valibot", "arktype"] as const;
export type Validator = (typeof validators)[number];

export const defaultValidator: Validator = "class-validator";

export const validatorTitles: Record<Validator, string> = {
	"class-validator": "class-validator",
	zod: "Zod",
	valibot: "Valibot",
	arktype: "ArkType"
};

/** NestJS 11 has no Standard Schema support: only class-validator works there */
export const isValidatorSupported = (validator: Validator, nestVersion: string): boolean =>
	validator === "class-validator" || nestVersion === "12";
