import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { ConfigNamespace } from "../../../core/config-namespaces.js";
import { when } from "../../../core/template-utils.js";
import type { UsageNote } from "../../../core/usage-notes.js";

export const MCP_DIR = "src/modules/mcp";

export const MCP_ACCESS = ["access-key", "oauth"] as const;
export type McpAccess = (typeof MCP_ACCESS)[number];

export const MCP_EXTENSIONS = ["stdio"] as const;
export type McpExtension = (typeof MCP_EXTENSIONS)[number];

export interface McpSettings {
	projectName: string;
	access: McpAccess;
	stdio: boolean;
	authentication: boolean;
	/** The document describes the REST routes; assistants read the tools from MCP itself */
	swagger: boolean;
	withConfig: boolean;
}

/** OAuth 2.1: this server only checks the tokens of an identity provider */
export const mcpConfigNamespace: ConfigNamespace = {
	name: "mcp",
	validators: ["IsUrl"],
	environment: `
  @IsUrl({ require_tld: false })
  public MCP_RESOURCE_URL!: string;

  @IsUrl({ require_tld: false })
  public MCP_ISSUER_URL!: string;

  @IsUrl({ require_tld: false })
  public MCP_JWKS_URL!: string;
`,
	config: `
  resource: env.MCP_RESOURCE_URL,
  issuer: env.MCP_ISSUER_URL,
  jwks: env.MCP_JWKS_URL
`
};

const constantsTemplate = ({ projectName, access }: McpSettings): GeneratedFile => ({
	name: "mcp.constants.ts",
	path: MCP_DIR,
	content: [
		`/** What clients show about this server; the instructions tell the model how to use it */
export const MCP_SERVER = {
  name: ${JSON.stringify(projectName)},
  version: "1.0.0",
  instructions: "Search before you change anything, and say what you changed."
} as const;`,
		...when(access === "access-key", 'export const MCP_API_KEY_HEADER = "x-api-key";')
	].join("\n\n")
});

const apiKeyGuardTemplate: GeneratedFile = {
	name: "mcp-api-key.guard.ts",
	path: MCP_DIR,
	content: `
import { createHash, timingSafeEqual } from "node:crypto";
import { type CanActivate, type ExecutionContext, Injectable } from "@nestjs/common";
import { MCP_API_KEY_HEADER } from "./mcp.constants";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** For agents of your own: clients send the key as a request header. Without MCP_API_KEY the endpoint stays closed */
@Injectable()
export class McpApiKeyGuard implements CanActivate {
  public canActivate(context: ExecutionContext): boolean {
    const { headers } = context.switchToHttp().getRequest<{ headers: Record<string, string | string[] | undefined> }>();
    const expected = process.env.MCP_API_KEY;
    const given = headers[MCP_API_KEY_HEADER];
    return !!expected && typeof given === "string" && timingSafeEqual(digest(given), digest(expected));
  }
}
`.trim()
};

const tokenVerifierTemplate: GeneratedFile = {
	name: "mcp-token.verifier.ts",
	path: MCP_DIR,
	content: `
import type { AuthInfo } from "@modelcontextprotocol/server";
import { JwtVerifier } from "@nestjs/authentication";
import type { McpTokenVerifier } from "@nestjs/mcp";

export interface McpOAuthSettings {
  /** Public URL of the MCP endpoint, and the audience of its tokens */
  resource: string;
  /** Identity provider whose tokens are accepted */
  issuer: string;
  /** Where the provider publishes its signing keys */
  jwks: string;
}

/** Accepts the JWT access tokens the identity provider issued for this server; it never issues any */
export class IdentityProviderTokenVerifier implements McpTokenVerifier {
  private readonly jwtVerifier: JwtVerifier;

  public constructor(private readonly settings: McpOAuthSettings) {
    this.jwtVerifier = new JwtVerifier({
      jwks: settings.jwks,
      issuer: settings.issuer,
      audience: settings.resource
    });
  }

  /** A bad signature, an expired token or another audience throws a JwtError: answered with 401 */
  public async verifyAccessToken(token: string): Promise<AuthInfo> {
    const claims = await this.jwtVerifier.verify(token);
    const clientId = claims.client_id ?? claims.sub;
    return {
      token,
      clientId: typeof clientId === "string" ? clientId : "unknown",
      scopes: typeof claims.scope === "string" ? claims.scope.split(" ") : [],
      expiresAt: claims.exp,
      resource: new URL(this.settings.resource)
    };
  }
}
`.trim()
};

function accessKeyModule({ authentication, swagger }: McpSettings): string {
	return `
${when(authentication, 'import { Public } from "@nestjs/authentication";\n').join("")}import { Module, UseGuards } from "@nestjs/common";
import { McpModule } from "@nestjs/mcp";
${when(swagger, 'import { ApiExcludeController } from "@nestjs/swagger";\n').join("")}import { MCP_SERVER } from "./mcp.constants";
import { McpApiKeyGuard } from "./mcp-api-key.guard";

/**
 * Serves every @Tool(), @Resource() and @Prompt() of the application at /mcp, under the global prefix. Pages of other
 * sites are refused: list the hostnames of browser clients in http.allowedOrigins
 */
@Module({
  imports: [
    McpModule.forRoot({
      ...MCP_SERVER,
      decorators: [${authentication ? "Public(), " : ""}${swagger ? "ApiExcludeController(), " : ""}UseGuards(McpApiKeyGuard)]
    })
  ]
})
export class AppMcpModule {}
`.trim();
}

function oauthModule({ authentication, swagger, withConfig }: McpSettings): string {
	const settings = withConfig
		? "({ resource, issuer, jwks }: McpConfig)"
		: `() => {
        const { MCP_RESOURCE_URL: resource = "", MCP_ISSUER_URL: issuer = "", MCP_JWKS_URL: jwks = "" } = process.env;
        return`;
	const options = `{
        ...MCP_SERVER,
        auth: {
          verifier: new IdentityProviderTokenVerifier({ resource, issuer, jwks }),
          resource,
          authorizationServers: [issuer]
        }
      }`;
	const decorators = [...when(authentication, "Public()"), ...when(swagger, "ApiExcludeController()")];
	const factory = withConfig ? `${settings} => (${options})` : `${settings} ${options};\n      }`;

	return `
${when(authentication, 'import { Public } from "@nestjs/authentication";\n').join("")}import { Module } from "@nestjs/common";
import { McpModule } from "@nestjs/mcp";
${when(swagger, 'import { ApiExcludeController } from "@nestjs/swagger";\n').join("")}${when(withConfig, 'import { type McpConfig, mcpConfig } from "@/config";\n').join("")}import { MCP_SERVER } from "./mcp.constants";
import { IdentityProviderTokenVerifier } from "./mcp-token.verifier";

/**
 * Serves every @Tool(), @Resource() and @Prompt() of the application at /mcp, under the global prefix. A request
 * without a token is told where to sign in (/.well-known/oauth-protected-resource); \`scopes\` on a tool asks for more
 */
@Module({
  imports: [
    McpModule.forRootAsync({${authentication ? "\n      // The token check of this module answers: the global guard's challenge does not point clients at the sign-in" : ""}${decorators.length > 0 ? `\n      decorators: [${decorators.join(", ")}],` : ""}
      ${withConfig ? "inject: [mcpConfig.KEY],\n      " : ""}useFactory: ${factory}
    })
  ]
})
export class AppMcpModule {}
`.trim();
}

const stdioTemplate: GeneratedFile = {
	name: "stdio.ts",
	path: "src",
	content: `
import { NestFactory } from "@nestjs/core";
import { McpStdioLogger, McpStdioServer } from "@nestjs/mcp";
import { AppModule } from "./app/app.module";

/**
 * The same MCP server for an assistant that starts it as a local process: after the build, its command is
 * \`node /path/to/this/project/dist/stdio.js\`, with the variables of .env in its environment. stdout carries the
 * protocol, so the logs go to stderr; never write to stdout with console.log
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: new McpStdioLogger() });
  await app.get(McpStdioServer).listen();
  await app.close();
}

void bootstrap();
`.trim()
};

export function mcpFiles(settings: McpSettings): GeneratedFile[] {
	const oauth = settings.access === "oauth";
	return [
		constantsTemplate(settings),
		oauth ? tokenVerifierTemplate : apiKeyGuardTemplate,
		{
			name: "mcp.module.ts",
			path: MCP_DIR,
			content: oauth ? oauthModule(settings) : accessKeyModule(settings)
		},
		...when(settings.stdio, stdioTemplate)
	];
}

export const MCP_USAGE: UsageNote = {
	title: "MCP Server",
	text: "A method with `@Tool()` in any provider becomes a tool of the server at `/mcp`.",
	code: `
import { Injectable } from "@nestjs/common";
import { Tool } from "@nestjs/mcp";
import * as z from "zod";

const AddInput = z.object({ a: z.number(), b: z.number() });

@Injectable()
export class CalculatorTools {
  @Tool({ name: "add", description: "Add two numbers", inputSchema: AddInput, annotations: { readOnlyHint: true } })
  public add({ a, b }: z.infer<typeof AddInput>) {
    return { total: a + b };
  }
}`
};
