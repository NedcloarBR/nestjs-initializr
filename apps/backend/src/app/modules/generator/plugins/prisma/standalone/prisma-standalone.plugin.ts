import { type GeneratorContext, Plugin } from "../../../../../common/index.js";
import { sqlDatabases } from "../../database/databases.js";
import { PRISMA_OPTIONS, PrismaBasePlugin } from "../prisma-base.js";
import { PrismaStandaloneTemplates } from "./templates/prisma-standalone.templates.js";

@Plugin({
	name: "prisma-standalone",
	displayName: "Prisma Standalone",
	description: "Prisma ORM integration for database management",
	priority: 800,
	conflicts: ["nestjs-prisma"],
	options: PRISMA_OPTIONS
})
export class PrismaPlugin extends PrismaBasePlugin {
	protected readonly moduleName = "prisma-standalone";

	public shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("prisma-standalone") ?? false;
	}

	protected generateTemplates(): void {
		const templates = PrismaStandaloneTemplates(this.withConfig, sqlDatabases[this.prismaType].adapter);
		this.createFile(templates.module.name, templates.module.path, templates.module.content);
		this.createFile(templates.service.name, templates.service.path, templates.service.content);
	}
}
