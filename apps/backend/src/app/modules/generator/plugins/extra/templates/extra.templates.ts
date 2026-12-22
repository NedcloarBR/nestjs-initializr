import { type MainType, PLATFORM_ADAPTERS } from "../../../../../constants/platforms.js";
import { BOOTSTRAP_ORDER, type BootstrapStep } from "../../../core/bootstrap-steps.js";

/**
 * Extra templates - `src/bootstrap` files of the extras (cors, helmet, compression, validation)
 */

function applicationType(mainType: MainType) {
	const { application } = PLATFORM_ADAPTERS[mainType];
	return { name: application, import: `import type { ${application} } from "@nestjs/platform-${mainType}";` };
}

/** Scalar loads its UI from jsDelivr through an inline script, which Helmet's default CSP blocks */
const SCALAR_HELMET_OPTIONS = `{
    contentSecurityPolicy: {
      directives: {
        scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"]
      }
    }
  }`;

export interface SecurityOptions {
	mainType: MainType;
	helmet: boolean;
	cors: boolean;
	/** Refuses state-changing requests that other sites' pages send; the authentication module needs it */
	csrf: boolean;
	withScalar: boolean;
}

/** One file for every protection, like setupSecurity of the lientrack template; the extras and authentication share it */
export function securityStep({ mainType, helmet, cors, csrf, withScalar }: SecurityOptions): BootstrapStep {
	const app = applicationType(mainType);
	const fastify = mainType === "fastify";
	const helmetOptions = withScalar ? SCALAR_HELMET_OPTIONS : "";
	const imports = [
		...(helmet ? [fastify ? 'import helmet from "@fastify/helmet";' : 'import helmet from "helmet";'] : []),
		app.import
	];
	const statements = [
		...(helmet
			? [
					fastify
						? `await app.register(helmet${helmetOptions && `, ${helmetOptions}`});`
						: `app.use(helmet(${helmetOptions}));`
				]
			: []),
		...(cors ? ['app.enableCors({ origin: "*" });'] : []),
		...(csrf ? ["app.enableCsrfProtection();"] : [])
	];
	const isAsync = helmet && fastify;

	return {
		order: BOOTSTRAP_ORDER.security,
		file: {
			name: "security.ts",
			exports: ["setupSecurity"],
			content: `
${imports.join("\n")}

/** Security headers, the origins that may call the API and cross-site writes refused */
export ${isAsync ? "async " : ""}function setupSecurity(app: ${app.name}): ${isAsync ? "Promise<void>" : "void"} {
  ${statements.join("\n  ")}
}
`.trim()
		},
		call: `${isAsync ? "await " : ""}setupSecurity(app);`
	};
}

export function compressionStep(mainType: MainType): BootstrapStep {
	const app = applicationType(mainType);
	const fastify = mainType === "fastify";

	return {
		order: BOOTSTRAP_ORDER.compression,
		file: {
			name: "compression.ts",
			exports: ["setupCompression"],
			content: fastify
				? `
import compression from "@fastify/compress";
${app.import}

export async function setupCompression(app: ${app.name}): Promise<void> {
  await app.register(compression);
}
`.trim()
				: `
import compression from "compression";
${app.import}

export function setupCompression(app: ${app.name}): void {
  app.use(compression());
}
`.trim()
		},
		call: fastify ? "await setupCompression(app);" : "setupCompression(app);"
	};
}

const classValidatorPipe = (app: { import: string; name: string }) => `
import { ValidationPipe } from "@nestjs/common";
${app.import}

/** Unknown fields are refused and the payloads become instances of their DTOs */
export function setupValidation(app: ${app.name}): void {
  app.useGlobalPipes(
    new ValidationPipe({
      always: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true
    })
  );
}
`;

const standardSchemaPipe = (app: { import: string; name: string }) => `
import { StandardSchemaValidationPipe } from "@nestjs/common";
${app.import}

/** Validates every @Body(), @Query() and @Param() that has a schema, and hands the handler what the schema returns */
export function setupValidation(app: ${app.name}): void {
  app.useGlobalPipes(new StandardSchemaValidationPipe());
}
`;

/** `standardSchema`: the DTOs are zod, valibot or arktype schemas instead of classes */
export function validationStep(mainType: MainType, standardSchema: boolean): BootstrapStep {
	const app = applicationType(mainType);

	return {
		order: BOOTSTRAP_ORDER.validation,
		file: {
			name: "validation.ts",
			exports: ["setupValidation"],
			content: (standardSchema ? standardSchemaPipe(app) : classValidatorPipe(app)).trim()
		},
		call: "setupValidation(app);"
	};
}

/** Graceful shutdown extra: a deploy (SIGTERM) lets the modules close their connections and finish what they were doing */
export function gracefulShutdownStep(mainType: MainType): BootstrapStep {
	const { application } = PLATFORM_ADAPTERS[mainType];
	return {
		order: BOOTSTRAP_ORDER.shutdown,
		file: {
			name: "graceful-shutdown.ts",
			exports: ["gracefulShutdown"],
			content: `
import { Logger } from "@nestjs/common";
import type { ${application} } from "@nestjs/platform-${mainType}";

export function gracefulShutdown(app: ${application}): void {
  app.enableShutdownHooks();
  Logger.verbose("Graceful shutdown enabled", "Bootstrap");
}
`.trim()
		},
		call: "gracefulShutdown(app);"
	};
}
