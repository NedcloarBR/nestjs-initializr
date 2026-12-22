import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { randomSecret } from "../../core/env-secrets.js";
import type { SqlDatabase } from "../database/databases.js";
import { databaseState } from "../database/sql-orm-base.js";
import { outboxStore } from "./outbox-store.js";
import {
	adminTokenDocs,
	OUTBOX_DATABASES,
	OUTBOX_DIR,
	OUTBOX_EXTENSIONS,
	OUTBOX_STORES,
	type OutboxExtension,
	outboxFiles,
	outboxUsage
} from "./templates/index.js";

/**
 * Outbox Plugin - @nestjs/outbox: messages saved in the transaction of the data they announce, then relayed
 *
 * The webhooks plugin turns it on too, since webhooks travel through it. Messages live in the TypeORM
 * database through the package's own stores, or in memory
 */
@Plugin({
	name: "outbox",
	displayName: "Outbox",
	description: "Transactional outbox with @nestjs/outbox: messages commit with your data and are relayed with retries",
	priority: 365,
	options: {
		outboxStore: {
			multiple: false,
			values: OUTBOX_STORES,
			default: "memory",
			requires: { typeorm: { option: { module: "typeorm", name: "database", values: OUTBOX_DATABASES } } }
		},
		extensions: { multiple: true, optional: true, values: OUTBOX_EXTENSIONS, default: [] }
	}
})
export class OutboxPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.some((name) => name === "outbox" || name === "webhooks") ?? false;
	}

	protected onGenerate(): void {
		const store = outboxStore(this.ctx.metadata) ?? "memory";
		const extensions = this.hasModule("outbox") ? this.getOption<OutboxExtension[]>("extensions") : [];
		const deadLetters = extensions.includes("dead-letters");

		this.addPkg("@nestjs/outbox");
		if (deadLetters) {
			this.addApiDocs(adminTokenDocs);
			this.appendEnv(
				[`OUTBOX_ADMIN_TOKEN=${randomSecret("outbox-admin")}`],
				"x-admin-token header of the /outbox routes, which show and requeue failed messages"
			);
		}

		const files = outboxFiles({
			store,
			database: store === "typeorm" ? this.getState<SqlDatabase>(databaseState("typeorm")) : undefined,
			deadLetters,
			authentication: this.hasModule("authentication")
		});
		for (const file of files) this.createFile(file.name, file.path, file.content);

		if (this.hasModule("outbox")) this.addUsage(outboxUsage(store));
		this.setConstants([{ import: "AppOutboxModule", from: `${OUTBOX_DIR}/outbox.module` }]);
	}
}
