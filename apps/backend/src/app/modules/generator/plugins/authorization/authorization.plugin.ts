import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";

/**
 * Authorization Plugin - @nestjs/authorization policies and roles for the accounts
 *
 * The authentication plugin registers AuthorizationModule after AuthenticationModule and gives users their roles
 */
@Plugin({
	name: "authorization",
	displayName: "Authorization",
	description: "Policies with @nestjs/authorization: every route declares who may call it",
	priority: 390,
	nestVersions: ["12"],
	dependencies: ["authentication"]
})
export class AuthorizationPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("authorization") ?? false;
	}

	protected onGenerate(): void {
		this.addPkg("@nestjs/authorization");
		this.appendEnv(["ADMIN_EMAILS="], "Emails that become admins on sign-up, comma-separated");
	}
}
