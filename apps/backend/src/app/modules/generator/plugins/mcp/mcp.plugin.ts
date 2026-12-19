import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { randomSecret } from "../../core/env-secrets.js";
import {
	MCP_ACCESS,
	MCP_DIR,
	MCP_EXTENSIONS,
	MCP_USAGE,
	type McpAccess,
	type McpExtension,
	mcpConfigNamespace,
	mcpFiles
} from "./templates/index.js";

/**
 * MCP Plugin - @nestjs/mcp: methods of the providers as tools, resources and prompts of a Model Context Protocol server
 *
 * Served at /mcp behind an API key or an OAuth identity provider, and optionally over stdio for local assistants
 */
@Plugin({
	name: "mcp",
	displayName: "MCP Server",
	description: "Lets AI assistants use the application through the Model Context Protocol, with @nestjs/mcp",
	priority: 345,
	nestVersions: ["12"],
	options: {
		mcpAccess: { multiple: false, values: MCP_ACCESS, default: "access-key" },
		extensions: { multiple: true, optional: true, values: MCP_EXTENSIONS, default: [] }
	}
})
export class McpPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("mcp") ?? false;
	}

	protected onGenerate(): void {
		const access = this.getOption<McpAccess>("mcpAccess");
		const extensions = this.getOption<McpExtension[]>("extensions");
		const authentication = this.hasModule("authentication");

		this.addPkg("@nestjs/mcp");
		this.addPkg("@modelcontextprotocol/server");
		this.addPkg("zod");
		if (access === "oauth") this.addPkg("@nestjs/authentication");
		this.writeEnvironment(access);

		const files = [
			...mcpFiles({
				projectName: this.projectName,
				access,
				stdio: extensions.includes("stdio"),
				authentication,
				swagger: this.hasModule("swagger"),
				withConfig: this.withConfig
			})
		];
		for (const file of files) this.createFile(file.name, file.path, file.content);

		this.addUsage(MCP_USAGE);
		this.setConstants([{ import: "AppMcpModule", from: `${MCP_DIR}/mcp.module` }]);
	}

	private writeEnvironment(access: McpAccess): void {
		if (access === "access-key") {
			this.appendEnv([`MCP_API_KEY=${randomSecret("mcp")}`], "x-api-key header of the MCP clients");
			return;
		}
		this.appendEnv(
			["MCP_RESOURCE_URL=http://localhost:4404/api/mcp"],
			"Public URL of the MCP endpoint: the audience of the access tokens"
		);
		this.appendEnv(
			["MCP_ISSUER_URL=https://auth.example.com", "MCP_JWKS_URL=https://auth.example.com/.well-known/jwks.json"],
			"Identity provider (Auth0, Keycloak, Entra ID...) whose tokens the MCP endpoint accepts"
		);
		if (this.withConfig) this.addConfigNamespace(mcpConfigNamespace);
	}
}
