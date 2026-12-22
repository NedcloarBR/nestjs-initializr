import type { MetadataDTO } from "../../dtos/metadata.dto.js";
import type { OutboxStoreName } from "./templates/index.js";

/**
 * Where the outbox of the project lives; undefined without one. Webhooks bring it, and are dispatched in the
 * transactions of their own store's database, so it has to live there too
 */
export function outboxStore({ modules = [], moduleOptions }: MetadataDTO): OutboxStoreName | undefined {
	const webhooks = modules.includes("webhooks");
	if (!(webhooks || modules.includes("outbox"))) return undefined;
	if (webhooks && moduleOptions?.webhooks?.webhookStore === "typeorm") return "typeorm";
	return moduleOptions?.outbox?.outboxStore === "typeorm" ? "typeorm" : "memory";
}
