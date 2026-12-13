import { LOGGER_PLUGIN } from "../../../constants/loggers.js";
import type { ModuleName } from "../../../constants/modules.js";
import type { MetadataDTO } from "../dtos/metadata.dto.js";

/** Pino was a module before the project had a choice of loggers: saved configurations still name it there */
export function normalizeLogger(metadata: MetadataDTO): MetadataDTO {
	const modules: readonly string[] = metadata.modules ?? [];
	if (!modules.includes("pino")) return metadata;
	return {
		...metadata,
		logger: metadata.logger ?? "pino",
		modules: modules.filter((name): name is ModuleName => name !== "pino")
	};
}

/** Whether a module, or the logger, is part of the project */
export function isSelected({ modules, logger }: MetadataDTO, name: string): boolean {
	return name === LOGGER_PLUGIN
		? Boolean(logger)
		: ((modules as readonly string[] | undefined)?.includes(name) ?? false);
}
