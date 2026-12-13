import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { PRISMA_STATE, type PrismaState } from "../prisma/prisma-base.js";
import type { SqlDatabase } from "./databases.js";
import { type DataOrm, dataOrm } from "./project-tables.js";
import { databaseState } from "./sql-orm-base.js";

/** Where the project keeps its data. Only after the plugins of the databases ran, which say their choice */
export function projectDatabase(ctx: GeneratorContext): { orm: DataOrm; database: SqlDatabase | undefined } {
	const orm = dataOrm(ctx);
	const database = orm.includes("prisma")
		? (ctx.state.get(PRISMA_STATE) as PrismaState | undefined)?.database
		: (ctx.state.get(databaseState(orm)) as SqlDatabase | undefined);
	return { orm, database };
}
