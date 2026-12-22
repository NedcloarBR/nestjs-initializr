import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { BOOTSTRAP_ORDER } from "../../core/bootstrap-steps.js";
import { randomSecret } from "../../core/env-secrets.js";
import type { SqlDatabase } from "../database/databases.js";
import { databaseState } from "../database/sql-orm-base.js";
import { adminTokenDocs, type OutboxStoreName } from "../outbox/templates/index.js";
import {
	WEBHOOK_DATABASES,
	WEBHOOK_EXTENSIONS,
	WEBHOOK_STORES,
	WEBHOOKS_DIR,
	type WebhookExtension,
	webhooksConfigNamespace,
	webhooksFiles,
	webhooksUsage
} from "./templates/index.js";

/**
 * Webhooks Plugin - @nestjs/webhooks: signed webhooks sent after the commit, and received ones verified on the raw body
 *
 * Travels through the outbox, which this plugin turns on
 */
@Plugin({
	name: "webhooks",
	displayName: "Webhooks",
	description: "Sends signed webhooks with retries and verifies the ones it receives, with @nestjs/webhooks",
	priority: 355,
	nestVersions: ["12"],
	// Declares Node.js 20, but imports tls.getCACertificates(), added in 22.15
	nodeVersions: ["22", "24"],
	dependencies: ["outbox"],
	options: {
		webhookStore: {
			multiple: false,
			values: WEBHOOK_STORES,
			default: "memory",
			requires: { typeorm: { option: { module: "typeorm", name: "database", values: WEBHOOK_DATABASES } } }
		},
		extensions: { multiple: true, optional: true, values: WEBHOOK_EXTENSIONS, default: ["webhook-routes"] }
	}
})
export class WebhooksPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("webhooks") ?? false;
	}

	protected onGenerate(): void {
		const store = this.getOption<OutboxStoreName>("webhookStore");
		const extensions = this.getOption<WebhookExtension[]>("extensions");
		const routes = extensions.includes("webhook-routes");

		this.addPkg("@nestjs/webhooks");
		if (routes) {
			this.addPkg("class-validator");
			this.addPkg("class-transformer");
		}
		this.writeEnvironment(routes);
		// Signatures are checked on the bytes received, so a route can verify webhooks without touching main.ts
		this.addBootstrapStep({ order: BOOTSTRAP_ORDER.security, createOptions: ["rawBody: true"] });
		if (this.withConfig) this.addConfigNamespace(webhooksConfigNamespace);

		const files = [
			...webhooksFiles({
				store,
				database: store === "typeorm" ? this.getState<SqlDatabase>(databaseState("typeorm")) : undefined,
				routes,
				authentication: this.hasModule("authentication"),
				withConfig: this.withConfig
			})
		];
		for (const file of files) this.createFile(file.name, file.path, file.content);

		this.addUsage(webhooksUsage(store));
		this.setConstants([{ import: "AppWebhooksModule", from: `${WEBHOOKS_DIR}/webhooks.module` }]);
	}

	private writeEnvironment(routes: boolean): void {
		this.appendEnv(
			[`WEBHOOKS_ENCRYPTION_KEY=${randomSecret("webhooks-a")}${randomSecret("webhooks-b")}`],
			"Seals the secrets of the webhook endpoints at rest, at least 32 characters"
		);
		this.appendEnv(
			["WEBHOOKS_ALLOW_LOCAL=false"],
			"true delivers webhooks over http:// and to this machine. For development only: it opens your network to whoever subscribes"
		);
		if (routes) {
			this.addApiDocs(adminTokenDocs);
			this.appendEnv(
				[`WEBHOOKS_ADMIN_TOKEN=${randomSecret("webhooks-admin")}`],
				"x-admin-token header of the /webhook-endpoints and /webhook-deliveries routes"
			);
		}
	}
}
