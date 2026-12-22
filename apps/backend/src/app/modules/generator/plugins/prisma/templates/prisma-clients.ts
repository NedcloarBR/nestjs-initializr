import { type ModuleParts, NO_PARTS } from "../../database/templates/module-parts.js";

/** How a provider gets the client, which its class then calls this.prisma */
export interface PrismaClientAccess {
	imports: string[];
	members: string;
	parts: ModuleParts;
}

export const prismaClients: Record<"prisma-standalone" | "nestjs-prisma", PrismaClientAccess> = {
	"prisma-standalone": {
		imports: ['import { PrismaService } from "@/database/prisma/prisma.service";'],
		members: "public constructor(private readonly prisma: PrismaService) {}",
		parts: {
			importLines: ['import { PrismaModule } from "@/database/prisma/prisma.module";'],
			imports: ["PrismaModule"]
		}
	},
	"nestjs-prisma": {
		imports: [
			'import type { CustomPrismaService } from "nestjs-prisma/dist/custom";',
			'import { PRISMA_SERVICE } from "@/database/prisma/prisma.constants";',
			'import type { PrismaClientType } from "@/database/prisma/prisma.extension";'
		],
		members: `public constructor(@Inject(PRISMA_SERVICE) private readonly prismaService: CustomPrismaService<PrismaClientType>) {}

  private get prisma(): PrismaClientType {
    return this.prismaService.client;
  }`,
		parts: NO_PARTS
	}
};
