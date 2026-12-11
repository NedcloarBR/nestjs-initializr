/** Modules a project can select; each one is the name of a generator plugin */
export const MODULE_NAMES = [
	"config",
	"graphql",
	"husky",
	"i18n",
	"necord",
	"necord-lavalink",
	"necord-localization",
	"necord-pagination",
	"nestwhats",
	"swagger",
	"scalar-api-reference",
	"toolkit",
	"nestjs-prisma",
	"prisma-standalone"
] as const;
export type ModuleName = (typeof MODULE_NAMES)[number];
