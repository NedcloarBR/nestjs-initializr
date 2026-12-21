import type { StandardSchemaValidator } from "../../../../../constants/validators.js";
import type { UsageNote } from "../../../core/usage-notes.js";

const SCHEMAS: Record<StandardSchemaValidator, { imports: string; schema: string; type: string }> = {
	zod: {
		imports: 'import { z } from "zod";',
		schema: `export const CreateNoteDto = z.object({
  title: z.string().min(1).max(120),
  tags: z.array(z.string()).optional()
});`,
		type: "export type CreateNoteDto = z.output<typeof CreateNoteDto>;"
	},
	valibot: {
		imports: 'import { toStandardJsonSchema } from "@valibot/to-json-schema";\nimport * as v from "valibot";',
		schema: `const CreateNoteSchema = v.object({
  title: v.pipe(v.string(), v.minLength(1), v.maxLength(120)),
  tags: v.optional(v.array(v.string()))
});

// toStandardJsonSchema lets the OpenAPI document describe it
export const CreateNoteDto = toStandardJsonSchema(CreateNoteSchema);`,
		type: "export type CreateNoteDto = v.InferOutput<typeof CreateNoteSchema>;"
	},
	arktype: {
		imports: 'import { type } from "arktype";',
		schema: `export const CreateNoteDto = type({
  "+": "delete",
  title: "0 < string <= 120",
  "tags?": "string[]"
});`,
		type: "export type CreateNoteDto = typeof CreateNoteDto.infer;"
	}
};

const TITLES: Record<StandardSchemaValidator, string> = { zod: "Zod", valibot: "Valibot", arktype: "ArkType" };

export function validationUsage(validator: StandardSchemaValidator, globalPipe: boolean): UsageNote {
	const { imports, schema, type } = SCHEMAS[validator];
	const pipe = globalPipe
		? ""
		: "\n\nWithout the Validation feature of the API there is no global pipe: add `@UsePipes(new StandardSchemaValidationPipe())` to the controller.";
	return {
		title: `Validation (${TITLES[validator]})`,
		text: `Request data and environment variables are validated with ${TITLES[validator]} schemas, through the Standard Schema support of NestJS. A schema and the type of what it returns share a name; pass the schema to \`@Body()\`, \`@Query()\` or \`@Param()\`, and the OpenAPI document describes it too.${pipe}`,
		code: `
${imports}
import { Body, Controller, Post } from "@nestjs/common";

${schema}
${type}

@Controller("notes")
export class NotesController {
  @Post()
  public create(@Body({ schema: CreateNoteDto }) body: CreateNoteDto) {
    return body;
  }
}
`
	};
}
