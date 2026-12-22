import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { APP_MODULE_DIR } from "../../core/project-layout.js";
import {
	GRAPHQL_DRIVERS,
	type GraphQLDriver,
	graphqlAppModuleUpdates,
	graphqlResolverTemplate
} from "./templates/index.js";

/**
 * GraphQL Plugin - Generates GraphQL module with Apollo Server or Mercurius
 *
 * This plugin creates:
 * - src/app/app.resolver.ts (example resolver)
 * - Updates AppModule with the GraphQL configuration
 *
 * Apollo supports Fastify and Express; Mercurius is a Fastify plugin
 */
@Plugin({
	name: "graphql",
	displayName: "GraphQL",
	description: "GraphQL API with Apollo Server or Mercurius and code-first approach",
	priority: 500,
	options: {
		driver: { values: GRAPHQL_DRIVERS, default: "apollo", requires: { mercurius: { platforms: ["fastify"] } } }
	}
})
export class GraphQLPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("graphql") ?? false;
	}

	protected onGenerate(): void {
		this.createFile(graphqlResolverTemplate.name, graphqlResolverTemplate.path, graphqlResolverTemplate.content);

		const driver = this.getOption<GraphQLDriver>("driver");
		const { imports, providers, module } = graphqlAppModuleUpdates(driver);
		this.replaceInFile(APP_MODULE_DIR, "app.module.ts", imports.replacer, imports.content);
		this.replaceInFile(APP_MODULE_DIR, "app.module.ts", providers.replacer, providers.content);

		this.addPkg("@nestjs/graphql");
		this.addPkg("graphql");
		if (driver === "apollo") this.addApolloPackages();
		else this.addMercuriusPackages();

		this.setConstants({
			importArray: module
		});
	}

	private addApolloPackages(): void {
		this.addPkg("@nestjs/apollo");
		this.addPkg("@apollo/server");
		if (this.isFastify) this.addPkg("@as-integrations/fastify");
		if (this.isExpress) this.addPkg("@as-integrations/express5");
	}

	private addMercuriusPackages(): void {
		this.addPkg("@nestjs/mercurius");
		this.addPkg("mercurius");
	}
}
