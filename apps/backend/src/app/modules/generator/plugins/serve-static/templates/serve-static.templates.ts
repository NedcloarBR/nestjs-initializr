import type { GeneratedFile } from "../../../../../common/interfaces/index.js";

export const STATIC_DIR = "src/modules/static";
/** Folder of the project the files are served from, next to dist */
export const PUBLIC_FOLDER = "public";

const constantsTemplate: GeneratedFile = {
	name: "static.constants.ts",
	path: STATIC_DIR,
	content: `
import { join } from "node:path";

/** Next to dist, in the working directory both locally and in the container */
export const PUBLIC_ROOT = join(process.cwd(), "${PUBLIC_FOLDER}");
`.trim()
};

function expressModule(withConfig: boolean): string {
	const prefix = withConfig
		? {
				imports: 'import { type AppConfig, appConfig } from "@/config";',
				inject: "inject: [appConfig.KEY],",
				parameters: "config: AppConfig",
				value: "config.prefix"
			}
		: { imports: "", inject: "", parameters: "", value: 'process.env.GLOBAL_PREFIX ?? "api"' };
	return `
import { Module } from "@nestjs/common";
import { ServeStaticModule } from "@nestjs/serve-static";
${prefix.imports}
import { PUBLIC_ROOT } from "./static.constants";

@Module({
  imports: [
    ServeStaticModule.forRootAsync({
      ${prefix.inject}
      useFactory: (${prefix.parameters}) => [{ rootPath: PUBLIC_ROOT, exclude: [\`/\${${prefix.value}}/{*path}\`] }]
    })
  ]
})
export class StaticModule {}
`.trim();
}

/** The Fastify loader of @nestjs/serve-static ignores `exclude`: without the route below, unknown API paths get index.html */
function fastifyModule(withConfig: boolean): string {
	const injected = withConfig
		? {
				imports: 'import { type AppConfig, appConfig } from "@/config";',
				constructor: "    @Inject(appConfig.KEY) private readonly config: AppConfig,\n",
				value: "this.config.prefix",
				common: "Inject, "
			}
		: { imports: "", constructor: "", value: 'process.env.GLOBAL_PREFIX ?? "api"', common: "" };
	return `
import { ${injected.common}Module, NotFoundException, type OnModuleInit } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { ServeStaticModule } from "@nestjs/serve-static";
import type { FastifyInstance } from "fastify";
${injected.imports}
import { PUBLIC_ROOT } from "./static.constants";

@Module({
  imports: [
    ServeStaticModule.forRoot({
      rootPath: PUBLIC_ROOT,
      // Like Express: unknown paths get index.html instead of a 404
      serveStaticOptions: { fallthrough: true }
    })
  ]
})
export class StaticModule implements OnModuleInit {
  public constructor(
${injected.constructor}    private readonly adapterHost: HttpAdapterHost
  ) {}

  /** More specific than the catch-all of index.html, so unknown API paths keep answering 404 */
  public onModuleInit(): void {
    const fastify = this.adapterHost.httpAdapter.getInstance<FastifyInstance>();
    fastify.all(\`/\${${injected.value}}/*\`, (request, reply) => {
      const error = new NotFoundException(\`Cannot \${request.method} \${request.url}\`);
      reply.status(error.getStatus()).send(error.getResponse());
    });
  }
}
`.trim();
}

function indexHtmlTemplate(projectName: string): GeneratedFile {
	return {
		name: "index.html",
		path: PUBLIC_FOLDER,
		content: `
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${projectName}</title>
  </head>
  <body>
    <h1>${projectName}</h1>
    <p>Served from the public folder. Put the build of your front-end here.</p>
  </body>
</html>
`.trim()
	};
}

interface ServeStaticOptions {
	fastify: boolean;
	withConfig: boolean;
	projectName: string;
}

export function serveStaticFiles({ fastify, withConfig, projectName }: ServeStaticOptions): GeneratedFile[] {
	return [
		constantsTemplate,
		{
			name: "static.module.ts",
			path: STATIC_DIR,
			content: fastify ? fastifyModule(withConfig) : expressModule(withConfig)
		},
		indexHtmlTemplate(projectName)
	];
}
