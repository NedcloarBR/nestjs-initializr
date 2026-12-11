import { type MainType, PLATFORM_ADAPTERS } from "../../../../../constants/platforms.js";
import { CONFIG_MAIN_PORT_LINE } from "../../config/templates/main.template.js";
import { MAIN_PORT_LINE } from "../../core/templates/main.template.js";

interface SwaggerTemplateOptions {
	mainType: MainType;
	projectName: string;
	withConfig: boolean;
	withI18n: boolean;
	withScalar: boolean;
}

const I18N_HEADER_PARAMETER = `
    .addGlobalParameters({
      in: "header",
      required: false,
      name: "x-lang",
      schema: { type: "string", example: "en-US" }
    })`;

/** Express responses have `send`; Fastify and node:http middleware only get the raw Node.js response */
function scalarSetup(mainType: MainType): string {
	const rawResponse = mainType === "express" ? "" : ", withFastify: true";
	return `
  app.use(\`/\${globalPrefix}/docs/reference\`, apiReference({ content: documentFactory${rawResponse} }));
  logger.verbose(\`API Reference is available at: http://localhost:\${port}/\${globalPrefix}/docs/reference\`);`;
}

export function swaggerTemplates({ mainType, projectName, withConfig, withI18n, withScalar }: SwaggerTemplateOptions) {
	const { application } = PLATFORM_ADAPTERS[mainType];
	const portLine = withConfig ? CONFIG_MAIN_PORT_LINE : MAIN_PORT_LINE;

	return {
		setup: {
			name: "swagger.ts",
			path: "src/lib",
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
    .setVersion("1.0.0")${withI18n ? I18N_HEADER_PARAMETER : ""}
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
		mainImport: {
			replacer: 'import { AppModule } from "./app.module";',
			content: 'import { AppModule } from "./app.module";\nimport { setupSwagger } from "./lib/swagger";'
		},
		mainSetup: {
			replacer: portLine,
			content: `${portLine}\n  setupSwagger(app, globalPrefix, port);`
		}
	};
}
