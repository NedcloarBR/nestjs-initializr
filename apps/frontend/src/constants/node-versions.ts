/** LTS releases only */
export const nodeVersions = ["20", "22", "24"] as const;
export type NodeVersion = (typeof nodeVersions)[number];
export const defaultNodeVersion: NodeVersion = "24";
