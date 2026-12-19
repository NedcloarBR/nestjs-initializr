import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { API_SECURITY_NONE } from "../../core/api-docs.js";
import { randomSecret } from "../../core/env-secrets.js";
import { projectDatabase } from "../database/project-database.js";
import { RedisPlugin } from "../database/redis-plugin.js";
import { securityStep } from "../extra/templates/index.js";
import { mailTemplateEngine } from "../mail/templates/index.js";
import { outboxStore } from "../outbox/outbox-store.js";
import { throttlerLimits } from "../throttler/templates/index.js";
import {
	AUTH_DIR,
	AUTH_METHODS,
	AUTH_SEEDS,
	AUTH_STORES,
	type AuthMethod,
	type AuthStore,
	authConfigNamespace,
	authDocsBuilders,
	authenticationFiles,
	PASSWORD_RESET_URL,
	prismaUserModel,
	usersStorage
} from "./templates/index.js";

/** Classes that receive requests: the global guard would answer 401 to all of them */
const ENTRY_POINTS = /^@(?:Controller|Resolver|WebSocketGateway)\(/m;

/**
 * Authentication Plugin - @nestjs/authentication with session cookies and/or JWT bearer tokens
 *
 * Its global guard requires a signed-in user everywhere; the routes of the other modules are marked @Public().
 * Users are kept in the database of the project, or in memory without one. With the mail module, sign-up sends a welcome
 * mail and the password can be reset by a link
 */
@Plugin({
	name: "authentication",
	displayName: "Authentication",
	description: "Sign-up, sign-in, session cookies and JWT bearer tokens with @nestjs/authentication",
	priority: 400,
	nestVersions: ["12"],
	options: {
		methods: { multiple: true, values: AUTH_METHODS, default: ["session"] },
		sessionStore: { multiple: false, values: AUTH_STORES, default: "redis" },
		seed: { multiple: true, optional: true, values: AUTH_SEEDS, default: [] },
		extensions: {
			multiple: true,
			optional: true,
			enablesPlugins: { prefix: "" },
			values: ["authorization"],
			default: []
		}
	}
})
export class AuthenticationPlugin extends RedisPlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("authentication") ?? false;
	}

	protected onGenerate(): void {
		const methods = this.getOption<AuthMethod[]>("methods");
		const store = this.getOption<AuthStore>("sessionStore");
		const demoAccounts = this.getOption<string[]>("seed").includes("demo-accounts");

		this.addPkg("@nestjs/authentication");
		this.addPkg("class-validator");
		this.addPkg("class-transformer");
		const redis = store === "redis" ? this.setupRedisClient() : [];
		const mails = this.hasModule("mail");
		if (methods.includes("jwt")) {
			// HS256 needs at least 32 bytes
			this.appendEnv([`JWT_SECRET=${randomSecret("jwt-a")}${randomSecret("jwt-b")}`], "Signs the access tokens");
		}
		if (mails) {
			this.appendEnv(
				[`${PASSWORD_RESET_URL.name}=${PASSWORD_RESET_URL.value}`],
				"Page of your front-end that asks for the new password: the link in the mail is this URL with ?token="
			);
		}
		const namespace = authConfigNamespace({ jwt: methods.includes("jwt"), mails });
		if (this.withConfig && namespace) this.addConfigNamespace(namespace);
		if (demoAccounts) {
			this.appendEnv(
				[`DEMO_ACCOUNTS_PASSWORD=${randomSecret("demo-accounts")}`],
				"Password of the demo accounts, created at startup outside production"
			);
		}

		const authorization = this.hasModule("authorization");
		const { orm, database } = projectDatabase(this.ctx);
		if (database && (orm === "prisma-standalone" || orm === "nestjs-prisma")) {
			this.appendToFile("prisma", "schema.prisma", prismaUserModel(database, authorization));
		}

		const files = authenticationFiles({
			store,
			methods,
			authorization,
			demoAccounts,
			withConfig: this.withConfig,
			mails,
			transactionalMails: mails && orm === "typeorm" && outboxStore(this.ctx.metadata) === "typeorm",
			throttler: this.hasModule("throttler") ? throttlerLimits(this.ctx.metadata) : undefined,
			projectName: this.projectName,
			requestContext: this.hasRequestContext,
			securityLog: Boolean(this.loggerLibrary),
			mailTemplateEngine: mailTemplateEngine(this.ctx.metadata),
			users: usersStorage(orm, database, authorization)
		});
		for (const file of files) this.createFile(file.name, file.path, file.content);

		// Refuses state-changing requests that other sites' pages send with the cookie; with Helmet or CORS the extras
		// write the same file
		if (methods.includes("session") && !(this.hasExtra("helmet") || this.hasExtra("cors"))) {
			this.addBootstrapStep(
				securityStep({ mainType: this.mainType, helmet: false, cors: false, csrf: true, withScalar: false })
			);
		}

		this.addApiDocs({
			builder: authDocsBuilders(methods),
			rules: [
				{ on: "@Public(", add: [API_SECURITY_NONE] },
				{ on: "@Authenticate({ optional: true", add: [API_SECURITY_NONE] }
			]
		});
		this.setConstants([...redis, { import: "AuthModule", from: `${AUTH_DIR}/auth.module` }]);
	}

	/** The routes of the other modules stay reachable; remove @Public() where a signed-in user should be required */
	protected onAfterGenerate(): void {
		for (const file of this.ctx.files.values()) {
			if (!(file.name.endsWith(".ts") && ENTRY_POINTS.test(file.content))) continue;
			// Files that already decide their own access, like the auth and posts controllers
			if (file.content.includes('"@nestjs/authentication"')) continue;
			file.content = `import { Public } from "@nestjs/authentication";\n${file.content.replace(
				ENTRY_POINTS,
				(decorator) => `// Open to anyone: remove to require a signed-in user\n@Public()\n${decorator}`
			)}`;
		}
	}
}
