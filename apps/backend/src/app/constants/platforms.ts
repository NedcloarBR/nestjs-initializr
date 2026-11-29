import type { NestVersion } from "./nest-versions.js";

export const MAIN_TYPES = ["fastify", "express", "node"] as const;
export type MainType = (typeof MAIN_TYPES)[number];

interface PlatformAdapter {
	adapter: string;
	application: string;
	/** NestJS majors that ship this platform package */
	nestVersions: readonly NestVersion[];
}

export const PLATFORM_ADAPTERS: Record<MainType, PlatformAdapter> = {
	fastify: { adapter: "FastifyAdapter", application: "NestFastifyApplication", nestVersions: ["11", "12"] },
	express: { adapter: "ExpressAdapter", application: "NestExpressApplication", nestVersions: ["11", "12"] },
	node: { adapter: "NodeAdapter", application: "NestNodeApplication", nestVersions: ["12"] }
};
