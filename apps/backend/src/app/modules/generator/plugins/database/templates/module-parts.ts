/** What a module imports to reach its repository, already as lines of code */
export interface ModuleParts {
	importLines: string[];
	imports: string[];
}

export const NO_PARTS: ModuleParts = { importLines: [], imports: [] };
