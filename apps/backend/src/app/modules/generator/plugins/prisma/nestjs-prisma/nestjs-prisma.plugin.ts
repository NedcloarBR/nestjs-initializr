import { type GeneratorContext, Plugin } from "../../../../../common/index.js";
import { sqlDatabases } from "../../database/databases.js";
import { PRISMA_OPTIONS, PrismaBasePlugin } from "../prisma-base.js";
import { NestJSPrismaTemplates } from "./templates/nestjs-prisma.templates.js";

@Plugin({
	name: "nestjs-prisma",
	displayName: "NestJS Prisma",
	description: "Prisma ORM integration for database management using nestjs-prisma",
	priority: 800,
	conflicts: ["prisma-standalone"],
	nestVersions: ["11"],
	options: PRISMA_OPTIONS
})
export class NestJSPrismaPlugin extends PrismaBasePlugin {
	protected readonly moduleName = "nestjs-prisma";

	public shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("nestjs-prisma") ?? false;
	}

	protected generateTemplates(): void {
		this.addPkg("nestjs-prisma");

		const templates = NestJSPrismaTemplates(this.withConfig, sqlDatabases[this.prismaType].adapter);
		this.createFile(templates.module.name, templates.module.path, templates.module.content);

		this.createFile(templates.extension.name, templates.extension.path, templates.extension.content);

		this.createFile(templates.constants.name, templates.constants.path, templates.constants.content);
	}
}
