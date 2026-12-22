import { type MainType, PLATFORM_ADAPTERS } from "../../../../../constants/platforms.js";
import { BOOTSTRAP_ORDER, type BootstrapStep } from "../../../core/bootstrap-steps.js";

/** DocumentBuilder call of each authentication scheme, and the name operations refer to it by */
const authSchemes = {
	bearer: { name: "bearer", builder: "addBearerAuth()" },
	basic: { name: "basic", builder: "addBasicAuth()" },
	"api-key": {
		name: "api-key",
		builder: 'addApiKey({ type: "apiKey", in: "header", name: "x-api-key" }, "api-key")'
	}
} as const;

export type SwaggerAuthScheme = keyof typeof authSchemes;
export const SWAGGER_AUTH_SCHEMES = Object.keys(authSchemes) as SwaggerAuthScheme[];

interface SwaggerTemplateOptions {
	mainType: MainType;
	projectName: string;
	/** Example for the language header, when the i18n module reads it */
	i18nLanguage?: string;
	/** Calls of DocumentBuilder the options and the other modules ask for */
	builders: readonly string[];
	withScalar: boolean;
}

function i18nHeaderParameter(language: string): string {
	return `
    .addGlobalParameters({
      in: "header",
      required: false,
      name: "x-lang",
      schema: { type: "string", example: "${language}" }
    })`;
}

/** Declares the chosen schemes and accepts any of them on every operation */
export const authBuilders = (schemes: readonly SwaggerAuthScheme[]): string[] =>
	schemes.flatMap((scheme) => [authSchemes[scheme].builder, `addSecurityRequirements("${authSchemes[scheme].name}")`]);

/** Express responses have `send`; Fastify and node:http middleware only get the raw Node.js response */
function scalarSetup(mainType: MainType): string {
	const rawResponse = mainType === "express" ? "" : ", withFastify: true";
	return `
  app.use(\`/\${globalPrefix}/docs/reference\`, apiReference({ content: documentFactory${rawResponse} }));
  logger.verbose(\`API Reference is available at: http://localhost:\${port}/\${globalPrefix}/docs/reference\`);`;
}

export function swaggerStep({
	mainType,
	projectName,
	i18nLanguage,
	builders,
	withScalar
}: SwaggerTemplateOptions): BootstrapStep {
	const { application } = PLATFORM_ADAPTERS[mainType];
	return {
		order: BOOTSTRAP_ORDER.docs,
		file: {
			name: "swagger.ts",
			exports: ["setupSwagger"],
			content: `
import { Logger } from "@nestjs/common";
import type { ${application} } from "@nestjs/platform-${mainType}";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";${
				withScalar ? '\nimport { apiReference } from "@scalar/nestjs-api-reference";' : ""
			}

/** swagger-ui passes each operation as an Immutable.js Map */
interface SwaggerOperation {
  get(key: "method"): string;
}

export function setupSwagger(app: ${application}, globalPrefix: string, port: number): void {
  const logger = new Logger("Documentation");
  const documentConfig = new DocumentBuilder()
    .setTitle(${JSON.stringify(projectName)})
    .setDescription(${JSON.stringify(`API Documentation for ${projectName}`)})
    .setVersion("1.0.0")${i18nLanguage ? i18nHeaderParameter(i18nLanguage) : ""}${[...new Set(builders)].map((call) => `\n    .${call}`).join("")}
    .build();

  const documentFactory = () => SwaggerModule.createDocument(app, documentConfig);

  SwaggerModule.setup(\`\${globalPrefix}/docs\`, app, documentFactory, {
    jsonDocumentUrl: \`\${globalPrefix}/docs/json\`,
    yamlDocumentUrl: \`\${globalPrefix}/docs/yaml\`,
    swaggerOptions: {
      operationsSorter: (a: SwaggerOperation, b: SwaggerOperation) => {
        const methodOrder = ["get", "post", "patch", "put", "delete"];
        return methodOrder.indexOf(a.get("method").toLowerCase()) - methodOrder.indexOf(b.get("method").toLowerCase());
      }
    }
  });
${withScalar ? scalarSetup(mainType) : ""}
  logger.verbose(\`Swagger is available at: http://localhost:\${port}/\${globalPrefix}/docs\`);
  logger.verbose(\`JSON is available at: http://localhost:\${port}/\${globalPrefix}/docs/json\`);
  logger.verbose(\`YAML is available at: http://localhost:\${port}/\${globalPrefix}/docs/yaml\`);
}
`.trim()
		},
		call: "setupSwagger(app, globalPrefix, port);"
	};
}
