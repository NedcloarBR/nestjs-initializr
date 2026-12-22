import type { Architecture } from "../../../../../constants/architectures.js";
import { MIN_FILES_FOR_LAYOUT } from "../../../core/architecture.js";
import type { UsageNote } from "../../../core/usage-notes.js";

const LAYOUTS: Record<Architecture, { title: string; text: string }> = {
	feature: {
		title: "Feature modules",
		text: `Each feature is a module in \`src/modules/<feature>\`, with a folder per role: \`controllers/\`, \`services/\`, \`repositories/\`, \`entities/\`, \`dto/\`, and \`guards/\`, \`stores/\` or \`handlers/\` when it has them. The module, its constants and its \`index.ts\` stay at its root. A module of fewer than ${MIN_FILES_FOR_LAYOUT} files stays flat.`
	},
	hexagonal: {
		title: "Hexagonal (ports and adapters)",
		text: "The hexagon is `src/core`: `core/domain/<feature>` holds the entities and the ports, the interfaces the feature needs from outside (`UsersRepository`), and `core/application/<feature>` the services and use cases, which only know the domain. Around it, `src/adapters/inbound/<feature>` has what drives the application (controllers, DTOs, guards, bot commands) and `src/adapters/outbound/<feature>` what the application drives (the repositories that implement the ports, models of the ORM, Redis stores); the database, mail, queues and logger are outbound adapters of the whole application in `src/adapters/outbound`. `src/modules/<feature>` keeps only the Nest module, which binds each port to its adapter: `{ provide: UsersRepository, useClass: TypeOrmUsersRepository }`."
	},
	clean: {
		title: "Clean Architecture",
		text: "The layers are folders of `src`, and each feature has its folder in them: `domain/<feature>` (entities and the interfaces of the repositories), `application/<feature>` (services and use cases), `presentation/<feature>` (controllers, DTOs, guards) and `infrastructure/<feature>` (repositories that implement the interfaces, models of the ORM, stores). Dependencies only point inwards: presentation and infrastructure on application, application on domain. What serves the whole application is in `src/infrastructure` (database, mail, queue, logger, locks) and `src/shared` (guards, decorators, pagination). `src/modules/<feature>` keeps only the Nest module, the composition root that binds each interface to its implementation."
	}
};

export function architectureUsage(architecture: Architecture): UsageNote {
	const { title, text } = LAYOUTS[architecture];
	return { title: `Architecture: ${title}`, text };
}
