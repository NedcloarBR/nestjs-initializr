import type { PrismaDatabaseConfig } from "../../databases.js";

export function NestJSPrismaTemplates(withConfigModule: boolean, adapter: PrismaDatabaseConfig["adapter"]) {
	const url = withConfigModule ? "config.url" : "process.env.DATABASE_URL";

	return {
		module: {
			name: "prisma.module.ts",
			path: "src/modules/database/prisma",
			content: `
import { Module } from "@nestjs/common";
import { CustomPrismaModule } from "nestjs-prisma/dist/custom";
import { prisma } from "./prisma.extension";
${withConfigModule ? 'import { type DatabaseConfig, databaseConfig } from "@/config";' : ""}
import { Services } from "@/constants/services";

@Module({
  imports: [
    CustomPrismaModule.forRootAsync({
      name: Services.Prisma,
      useFactory: (${withConfigModule ? "config: DatabaseConfig" : ""}) => {
        return prisma${withConfigModule ? "(config)" : "()"};
      },
      ${withConfigModule ? "inject: [databaseConfig.KEY]" : ""}
    }),
  ],
})
export class PrismaModule {}
`.trim()
		},
		extension: {
			name: "prisma.extension.ts",
			path: "src/modules/database/prisma",
			content: `
import { ${adapter.name} } from "${adapter.package}";
import { PrismaClient } from "@/generated/prisma/client";
${withConfigModule ? 'import type { DatabaseConfig } from "@/config";' : ""}

export const prisma = (${withConfigModule ? "config: DatabaseConfig" : ""}) => {
  const adapter = new ${adapter.name}(${adapter.options(url)});
  return new PrismaClient({ adapter });
}

export type PrismaClientType = ReturnType<typeof prisma>;
`.trim()
		}
	};
}
