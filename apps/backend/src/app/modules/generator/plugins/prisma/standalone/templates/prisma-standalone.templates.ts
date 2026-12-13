import type { PrismaDatabaseConfig } from "../../databases.js";

export function PrismaStandaloneTemplates(withConfigModule: boolean, adapter: PrismaDatabaseConfig["adapter"]) {
	const url = withConfigModule ? "config.url" : "process.env.DATABASE_URL";

	return {
		module: {
			name: "prisma.module.ts",
			path: "src/modules/database/prisma",
			content: `
import { Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

@Module({
  imports: [],
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
`.trim()
		},
		service: {
			name: "prisma.service.ts",
			path: "src/modules/database/prisma",
			content: `
import { Injectable ${withConfigModule ? ", Inject" : ""} } from "@nestjs/common";
import { PrismaClient } from "@/generated/prisma/client";
import { ${adapter.name} } from "${adapter.package}";
${withConfigModule ? 'import { type DatabaseConfig, databaseConfig } from "@/config";' : ""}

@Injectable()
export class PrismaService extends PrismaClient {
  public constructor(${withConfigModule ? "@Inject(databaseConfig.KEY) config: DatabaseConfig" : ""}) {
    const adapter = new ${adapter.name}(${adapter.options(url)});
    super({ adapter });
  }
}
`.trim()
		}
	};
}
