import type { MetadataDTO } from "../../modules/generator/dtos/metadata.dto.js";
import type { GeneratedFile, PackageDependency, Script } from "./generator-plugin.interface.js";

/**
 * Shared context passed to all plugins during generation
 * Acts as a shared state container
 *
 * Reutiliza o MetadataDTO existente
 */
export interface GeneratorContext {
	/**
	 * Unique identifier for this generation
	 */
	readonly id: string;

	/**
	 * Generation metadata/options (uses existing MetadataDTO)
	 */
	readonly metadata: MetadataDTO;

	/**
	 * Generated files map (path/name -> file)
	 */
	readonly files: Map<string, GeneratedFile>;

	/**
	 * Collected package dependencies
	 */
	readonly packages: PackageDependency[];

	/**
	 * Collected npm scripts
	 */
	readonly scripts: Script[];

	/**
	 * Root folders to include in the zip (e.g., "prisma", "scripts")
	 */
	readonly rootFolders: string[];

	/**
	 * Shared state for inter-plugin communication
	 */
	readonly state: Map<string, unknown>;
}

/**
 * Factory function to create a new generator context
 */
export function createContext(id: string, metadata: MetadataDTO): GeneratorContext {
	return {
		id,
		metadata,
		files: new Map(),
		packages: [],
		scripts: [],
		rootFolders: [],
		state: new Map()
	};
}
