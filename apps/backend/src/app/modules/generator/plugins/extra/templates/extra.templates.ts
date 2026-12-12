import type { MainType } from "../../../../../constants/platforms.js";
import { CONFIG_MAIN_PORT_LINE } from "../../config/templates/main.template.js";
import { MAIN_PORT_LINE } from "../../core/templates/main.template.js";

/**
 * Extra templates - Generates configuration snippets for extras (cors, helmet, compression, validation)
 *
 * These are updates to main.ts based on the selected extras
 */

function afterPortLine(withConfigModule: boolean, statement: string) {
	const portLine = withConfigModule ? CONFIG_MAIN_PORT_LINE : MAIN_PORT_LINE;
	return { replacer: portLine, content: `${portLine}\n  ${statement}` };
}

export function corsTemplates(withConfigModule: boolean) {
	return {
		mainUpdate: afterPortLine(withConfigModule, 'app.enableCors({ origin: "*" });')
	};
}

/** Scalar loads its UI from jsDelivr through an inline script, which Helmet's default CSP blocks */
const SCALAR_HELMET_OPTIONS = `{
    contentSecurityPolicy: {
      directives: {
        scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"]
      }
    }
  }`;

export function helmetTemplates(mainType: MainType, withConfigModule: boolean, withScalar = false) {
	const importStatement =
		mainType === "fastify" ? 'import helmet from "@fastify/helmet";' : 'import helmet from "helmet";';

	const options = withScalar ? SCALAR_HELMET_OPTIONS : "";
	const useStatement =
		mainType === "fastify" ? `await app.register(helmet${options && `, ${options}`});` : `app.use(helmet(${options}));`;

	return {
		import: {
			replacer: 'import { NestFactory } from "@nestjs/core";',
			content: `import { NestFactory } from "@nestjs/core";
${importStatement}`
		},
		mainUpdate: afterPortLine(withConfigModule, useStatement)
	};
}

export function compressionTemplates(mainType: MainType, withConfigModule: boolean) {
	const importStatement =
		mainType === "fastify" ? 'import compression from "@fastify/compress";' : 'import compression from "compression";';

	const useStatement = mainType === "fastify" ? "await app.register(compression);" : "app.use(compression());";

	return {
		import: {
			replacer: 'import { NestFactory } from "@nestjs/core";',
			content: `import { NestFactory } from "@nestjs/core";
${importStatement}`
		},
		mainUpdate: afterPortLine(withConfigModule, useStatement)
	};
}

export function validationTemplates(withConfigModule: boolean) {
	return {
		import: {
			replacer: "import { Logger ",
			content: "import { Logger, ValidationPipe "
		},
		mainUpdate: afterPortLine(
			withConfigModule,
			`app.useGlobalPipes(
    new ValidationPipe({
      always: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true
    })
  );`
		)
	};
}
