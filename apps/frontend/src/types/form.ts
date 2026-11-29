// biome-ignore lint/style/useImportType: Used to create the type correctly
import { z } from "zod";
import type { generatorFormSchema } from "@/forms/generator-form-schema";

/** Values after validation (defaults applied) */
export type GeneratorFormDataType = z.output<ReturnType<typeof generatorFormSchema>>;

/** Values held by the form before validation (fields with defaults are optional) */
export type GeneratorFormInputType = z.input<ReturnType<typeof generatorFormSchema>>;
