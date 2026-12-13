import { APP_MODULE_DIR } from "../../../core/project-layout.js";

/**
 * GraphQL templates - Generates GraphQL module with Apollo Server or Mercurius
 */

export const graphqlResolverTemplate = {
	name: "app.resolver.ts",
	path: APP_MODULE_DIR,
	content: `
import { Query, Resolver } from "@nestjs/graphql";
import { AppService } from "./app.service";

@Resolver()
export class AppResolver {
  public constructor(private readonly appService: AppService) {}

  @Query(() => String)
  public hello(): string {
    return this.appService.getHello();
  }
}
`.trim()
};

export const GRAPHQL_DRIVERS = ["apollo", "mercurius"] as const;
export type GraphQLDriver = (typeof GRAPHQL_DRIVERS)[number];

const drivers = {
	apollo: { package: "@nestjs/apollo", name: "ApolloDriver", options: "" },
	// Apollo serves its own sandbox; Mercurius only serves GraphiQL when asked to
	mercurius: {
		package: "@nestjs/mercurius",
		name: "MercuriusDriver",
		options: '\n      graphiql: process.env.NODE_ENV !== "production",'
	}
} as const;

export function graphqlAppModuleUpdates(driver: GraphQLDriver) {
	const { package: driverPackage, name, options } = drivers[driver];
	return {
		imports: {
			replacer: 'import { Module } from "@nestjs/common";',
			content: `import { Module } from "@nestjs/common";
import { GraphQLModule } from "@nestjs/graphql";
import { ${name}, ${name}Config } from "${driverPackage}";
import path from "node:path";
import { AppResolver } from "./app.resolver";`
		},
		providers: {
			replacer: "providers: [",
			content: "providers: [AppResolver, "
		},
		module: `GraphQLModule.forRoot<${name}Config>({
      driver: ${name},${options}
      // In production the schema stays in memory: the container is read-only
      autoSchemaFile: process.env.NODE_ENV === "production" || path.resolve(process.cwd(), "src/__generated__/schema.gql")
    })`
	};
}
