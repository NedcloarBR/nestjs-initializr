import type { ModuleNames } from "../../../../../types/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";

/** Modules that can keep the data of the project; with more than one selected, the first of this list does */
export const DATA_ORMS = [
	"typeorm",
	"drizzle",
	"prisma-standalone",
	"nestjs-prisma",
	"sequelize",
	"mongoose"
] as const satisfies readonly ModuleNames[];
export type DataOrm = (typeof DATA_ORMS)[number] | "memory";

/** Tables that come with the project, named as their migrations in src/assets/migrations */
export type TableSet = "users" | "users-roles";

const isSelected = (ctx: GeneratorContext, name: ModuleNames) => ctx.metadata.modules?.includes(name) ?? false;

export const dataOrm = (ctx: GeneratorContext): DataOrm => DATA_ORMS.find((name) => isSelected(ctx, name)) ?? "memory";

/** What this ORM keeps: the accounts, with authentication */
export function storedTables(ctx: GeneratorContext, orm: DataOrm): TableSet[] {
	if (dataOrm(ctx) !== orm || !isSelected(ctx, "authentication")) return [];
	return [isSelected(ctx, "authorization") ? "users-roles" : "users"];
}
