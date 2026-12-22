export const architectures = ["feature", "hexagonal", "clean"] as const;
export type Architecture = (typeof architectures)[number];

export const defaultArchitecture: Architecture = "feature";
