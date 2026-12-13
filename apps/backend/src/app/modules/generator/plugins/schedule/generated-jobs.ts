import type { ModuleName } from "../../../../constants/modules.js";
import type { MetadataDTO } from "../../dtos/metadata.dto.js";

/** Modules with a table that a nightly or hourly job keeps small, and the option that puts them in the database */
const MODULES_WITH_JOBS = { idempotency: "idempotencyStore", webhooks: "webhookStore" } as const;

export const hasGeneratedJobs = ({ modules = [], moduleOptions }: MetadataDTO): boolean =>
	Object.entries(MODULES_WITH_JOBS).some(
		([name, option]) =>
			modules.includes(name as keyof typeof MODULES_WITH_JOBS) && moduleOptions?.[name]?.[option] === "typeorm"
	);

/** Whether something in the project runs outside a request: a cron or a queue */
export const runsJobs = (metadata: MetadataDTO): boolean =>
	hasGeneratedJobs(metadata) || ["schedule", "bullmq"].some((name) => metadata.modules?.includes(name as ModuleName));
