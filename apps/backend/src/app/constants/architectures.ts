/** How the modules of the generated project are organized */
export const ARCHITECTURES = ["feature", "hexagonal", "clean"] as const;
export type Architecture = (typeof ARCHITECTURES)[number];

export const DEFAULT_ARCHITECTURE: Architecture = "feature";

/** Name of the plugin that moves the files into the chosen architecture */
export const ARCHITECTURE_PLUGIN = "architecture";
