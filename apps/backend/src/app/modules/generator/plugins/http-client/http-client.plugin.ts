import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { HTTP_CLIENT_MODULES, type HttpClientLibrary, httpClientUsage } from "./templates/index.js";

/**
 * HTTP Client Plugin - Calls to external APIs
 *
 * NestJS 12 uses the official @nestjs/http-client, built on the native fetch; NestJS 11 keeps @nestjs/axios
 */
@Plugin({
	name: "http-client",
	displayName: "HTTP Client",
	description: "HTTP client for external APIs: @nestjs/http-client on NestJS 12 and @nestjs/axios on NestJS 11",
	priority: 400
})
export class HttpClientPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("http-client") ?? false;
	}

	protected onGenerate(): void {
		const library = this.forNestVersion<HttpClientLibrary>({ "11": "@nestjs/axios", "12": "@nestjs/http-client" });

		this.addPkg(library);
		if (library === "@nestjs/axios") this.addPkg("axios");

		this.addUsage(httpClientUsage(library));
		this.setConstants({ ...HTTP_CLIENT_MODULES[library], package: library });
	}
}
