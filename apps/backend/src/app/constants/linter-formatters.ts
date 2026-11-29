export const LINTER_FORMATTERS = ["biome", "eslint-prettier", "oxlint-prettier"] as const;
export type LinterFormatter = (typeof LINTER_FORMATTERS)[number];
