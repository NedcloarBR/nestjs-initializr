import { ModuleCategory, type ModuleType } from "@/types/module";
import { loggerOptionsKey } from "./loggers";

const rawModules = [
	{
		title: "@nestjs/config",
		name: "config",
		descriptionKey: "Modules.config.description",
		iconType: "svg",
		category: ModuleCategory.CONFIG
	},
	{
		title: "Swagger",
		name: "swagger",
		descriptionKey: "Modules.swagger.description",
		iconType: "svg",
		category: ModuleCategory.DOCUMENTATION
	},
	{
		title: "Necord",
		name: "necord",
		descriptionKey: "Modules.necord.description",
		iconType: "svg",
		category: ModuleCategory.INTEGRATIONS
	},
	{
		title: "NestWhats",
		name: "nestwhats",
		descriptionKey: "Modules.nestwhats.description",
		iconType: "svg",
		category: ModuleCategory.INTEGRATIONS
	},
	{
		title: "GraphQL",
		name: "graphql",
		descriptionKey: "Modules.graphql.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "Husky",
		name: "husky",
		descriptionKey: "Modules.husky.description",
		iconType: "svg",
		category: ModuleCategory.CONFIG
	},
	{
		title: "GitHub Actions",
		name: "github-actions",
		descriptionKey: "Modules.github-actions.description",
		iconType: "svg",
		category: ModuleCategory.CONFIG
	},
	{
		title: "Dev Container",
		name: "devcontainer",
		descriptionKey: "Modules.devcontainer.description",
		iconType: "svg",
		category: ModuleCategory.CONFIG
	},
	{
		title: "NestJS i18n",
		name: "i18n",
		descriptionKey: "Modules.i18n.description",
		iconType: "svg",
		category: ModuleCategory.UTILITY
	},
	{
		title: "@nedcloarbr/nestjs-toolkit",
		name: "toolkit",
		descriptionKey: "Modules.toolkit.description",
		iconType: "svg",
		category: ModuleCategory.UTILITY
	},
	{
		title: "nestjs-prisma",
		name: "nestjs-prisma",
		descriptionKey: "Modules.nestjs-prisma.description",
		iconType: "svg",
		category: ModuleCategory.DATABASE
	},
	{
		title: "Prisma Standalone",
		name: "prisma-standalone",
		descriptionKey: "Modules.prisma-standalone.description",
		iconType: "svg",
		category: ModuleCategory.DATABASE
	},
	{
		title: "Health Check",
		name: "health",
		descriptionKey: "Modules.health.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "Rate Limit",
		name: "throttler",
		descriptionKey: "Modules.throttler.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "Request Context",
		name: "cls",
		descriptionKey: "Modules.cls.description",
		iconType: "svg",
		category: ModuleCategory.UTILITY
	},
	{
		title: "REPL",
		name: "repl",
		descriptionKey: "Modules.repl.description",
		iconType: "svg",
		category: ModuleCategory.UTILITY
	},
	{
		title: "Schedule",
		name: "schedule",
		descriptionKey: "Modules.schedule.description",
		iconType: "svg",
		category: ModuleCategory.UTILITY
	},
	{
		title: "HTTP Client",
		name: "http-client",
		descriptionKey: "Modules.http-client.description",
		iconType: "svg",
		category: ModuleCategory.UTILITY
	},
	{
		title: "TypeORM",
		name: "typeorm",
		descriptionKey: "Modules.typeorm.description",
		iconType: "svg",
		category: ModuleCategory.DATABASE
	},
	{
		title: "Drizzle ORM",
		name: "drizzle",
		descriptionKey: "Modules.drizzle.description",
		iconType: "svg",
		category: ModuleCategory.DATABASE
	},
	{
		title: "Sequelize",
		name: "sequelize",
		descriptionKey: "Modules.sequelize.description",
		iconType: "svg",
		category: ModuleCategory.DATABASE
	},
	{
		title: "Mongoose",
		name: "mongoose",
		descriptionKey: "Modules.mongoose.description",
		iconType: "svg",
		category: ModuleCategory.DATABASE
	},
	{
		title: "Cache",
		name: "cache",
		descriptionKey: "Modules.cache.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "BullMQ",
		name: "bullmq",
		descriptionKey: "Modules.bullmq.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "Event Emitter",
		name: "event-emitter",
		descriptionKey: "Modules.event-emitter.description",
		iconType: "svg",
		category: ModuleCategory.UTILITY
	},
	{
		title: "CQRS",
		name: "cqrs",
		descriptionKey: "Modules.cqrs.description",
		iconType: "svg",
		category: ModuleCategory.UTILITY
	},
	{
		title: "WebSockets",
		name: "websockets",
		descriptionKey: "Modules.websockets.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "Microservices",
		name: "microservices",
		descriptionKey: "Modules.microservices.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "Serve Static",
		name: "serve-static",
		descriptionKey: "Modules.serve-static.description",
		iconType: "svg",
		category: ModuleCategory.UTILITY
	},
	{
		title: "Elasticsearch",
		name: "elasticsearch",
		descriptionKey: "Modules.elasticsearch.description",
		iconType: "svg",
		category: ModuleCategory.DATABASE
	},
	{
		title: "Mail",
		name: "mail",
		descriptionKey: "Modules.mail.description",
		iconType: "svg",
		category: ModuleCategory.INTEGRATIONS
	},
	{
		title: "Storage",
		name: "storage",
		descriptionKey: "Modules.storage.description",
		iconType: "svg",
		category: ModuleCategory.INTEGRATIONS
	},
	{
		title: "Authentication",
		name: "authentication",
		descriptionKey: "Modules.authentication.description",
		iconType: "svg",
		category: ModuleCategory.INTEGRATIONS
	},
	{
		title: "Distributed Locks",
		name: "locks",
		descriptionKey: "Modules.locks.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "Resilience",
		name: "resilience",
		descriptionKey: "Modules.resilience.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "Idempotency Keys",
		name: "idempotency",
		descriptionKey: "Modules.idempotency.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "Outbox",
		name: "outbox",
		descriptionKey: "Modules.outbox.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "Durable Workflows",
		name: "workflows",
		descriptionKey: "Modules.workflows.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "Webhooks",
		name: "webhooks",
		descriptionKey: "Modules.webhooks.description",
		iconType: "svg",
		category: ModuleCategory.INFRA
	},
	{
		title: "MCP Server",
		name: "mcp",
		descriptionKey: "Modules.mcp.description",
		iconType: "svg",
		category: ModuleCategory.INTEGRATIONS
	},
	{
		title: "AI",
		name: "ai",
		descriptionKey: "Modules.ai.description",
		iconType: "svg",
		category: ModuleCategory.INTEGRATIONS
	},
	{
		title: "NestJS Observe",
		name: "observe",
		descriptionKey: "Modules.observe.description",
		iconType: "svg",
		category: ModuleCategory.INTEGRATIONS
	},
	{
		title: "Sentry",
		name: "sentry",
		descriptionKey: "Modules.sentry.description",
		iconType: "svg",
		category: ModuleCategory.INTEGRATIONS
	},
	{
		title: "OpenTelemetry",
		name: "opentelemetry",
		descriptionKey: "Modules.opentelemetry.description",
		iconType: "svg",
		category: ModuleCategory.INTEGRATIONS
	}
] as const;

export type ModuleName = (typeof rawModules)[number]["name"];

export function getModuleTitle(name: string): string {
	if (name === loggerOptionsKey) return "Logger";
	return rawModules.find((module) => module.name === name)?.title ?? name;
}

export function isModuleName(name: string): name is ModuleName {
	return rawModules.some((module) => module.name === name);
}

export function getModuleIconType(name: string): "svg" | "png" {
	return rawModules.find((module) => module.name === name)?.iconType ?? "svg";
}

/** Names used by configs saved before they matched the generator's plugin names */
const legacyModuleNames: Record<string, ModuleName> = {
	"nestjs-i18n": "i18n",
	"nestjs-toolkit": "toolkit"
};

export function normalizeModuleNames(names: string[] = []): string[] {
	return [...new Set(names.map((name) => legacyModuleNames[name] ?? name))];
}

export const modules = (t: (key: string) => string) => {
	const newModules = (rawModules as unknown as ModuleType[]).map((mod) => ({
		...mod,
		description: t(mod.descriptionKey)
	}));
	return newModules;
};

/** Each database module has a database of its own; only the two Prisma setups share a client and a schema */
export const moduleConflicts: Record<string, ModuleName[]> = {
	"nestjs-prisma": ["prisma-standalone"],
	"prisma-standalone": ["nestjs-prisma"]
};

export const linterFormatterRequiredModules: ModuleName[] = ["husky"];

/** Modules that only work with others turned on: @nestjs/webhooks delivers through @nestjs/outbox */
export const moduleRequirements: Partial<Record<ModuleName, ModuleName[]>> = {
	webhooks: ["outbox"]
};

export const missingRequirements = (name: string, selected: readonly string[]): ModuleName[] =>
	(moduleRequirements[name as ModuleName] ?? []).filter((module) => !selected.includes(module));
