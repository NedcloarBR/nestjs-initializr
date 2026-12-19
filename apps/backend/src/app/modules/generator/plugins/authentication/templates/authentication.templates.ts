import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { ConfigNamespace } from "../../../core/config-namespaces.js";
import { when } from "../../../core/template-utils.js";
import type { MailTemplateEngineName } from "../../mail/templates/index.js";
import type { ThrottlerLimits } from "../../throttler/templates/index.js";
import {
	accountMailFiles,
	PASSWORD_RESET_URL,
	passwordDtoFiles,
	redisEmailTokenStoreTemplate
} from "./account-mails.templates.js";
import { AUTH_DIR, redisRefreshTokenStoreTemplate, redisSessionStoreTemplate } from "./redis-stores.templates.js";
import { type UsersStorage, usersRepositoryTemplate } from "./users-storage.templates.js";

/** Where sessions and refresh tokens live */
export const AUTH_STORES = ["redis", "memory"] as const;
export type AuthStore = (typeof AUTH_STORES)[number];

/** How clients prove who they are: a session cookie (browsers) or a JWT bearer token (mobile apps, other services) */
export const AUTH_METHODS = ["session", "jwt"] as const;
export type AuthMethod = (typeof AUTH_METHODS)[number];

export const AUTH_SEEDS = ["demo-accounts"] as const;

const DTO_DIR = `${AUTH_DIR}/dto`;

export interface AuthenticationSettings {
	store: AuthStore;
	methods: readonly AuthMethod[];
	authorization: boolean;
	demoAccounts: boolean;
	withConfig: boolean;
	/** With the mail module: a welcome mail, and links to reset the password */
	mails: boolean;
	/** The outbox shares the database of the accounts: the account and its mail commit together */
	transactionalMails: boolean;
	/** Set with the throttler: sign-in and the routes that send mail get a lower limit */
	throttler: ThrottlerLimits | undefined;
	projectName: string;
	users: UsersStorage;
	/** The lines of a request say which account made it */
	requestContext: boolean;
	/** With a logger: sign-ins and password changes are logged */
	securityLog: boolean;
	/** Syntax of the account mails, the one of the mail module */
	mailTemplateEngine: MailTemplateEngineName;
}

const has = (settings: AuthenticationSettings, method: AuthMethod) => settings.methods.includes(method);

/** With JWT alone too when passwords can be reset: the package then ends the user's sessions, and asks for their store */
const needsRedisSessions = (settings: AuthenticationSettings): boolean =>
	settings.store === "redis" && (has(settings, "session") || settings.mails);

/** Undefined when nothing of the configuration belongs to this module */
export function authConfigNamespace({ jwt, mails }: { jwt: boolean; mails: boolean }): ConfigNamespace | undefined {
	if (!(jwt || mails)) return undefined;
	return {
		name: "auth",
		validators: [...when(mails, "IsUrl"), ...when(jwt, "MinLength")],
		environment: [
			...when(jwt, "\n  @MinLength(32)\n  public JWT_SECRET!: string;\n"),
			...when(mails, `\n  @IsUrl({ require_tld: false })\n  public ${PASSWORD_RESET_URL.name}!: string;\n`)
		].join(""),
		config: [
			...when(jwt, "jwtSecret: env.JWT_SECRET"),
			...when(mails, `passwordResetUrl: env.${PASSWORD_RESET_URL.name}`)
		].join(",\n  ")
	};
}

/** Attempts by one client on the routes where it could guess a password or send mail to someone */
function attemptsConstant(limits: ThrottlerLimits): string {
	const name = limits === "tiered" ? "[ThrottlerName.LONG]" : "default";
	return `/** Of one client, on the routes where it could guess a password or make the API send mail */
export const AUTH_ATTEMPTS = { ${name}: { limit: 10, ttl: 60_000 } };`;
}

function constantsTemplate(settings: AuthenticationSettings): GeneratedFile {
	const redis = settings.store === "redis";
	const sections = [
		...when(settings.throttler !== undefined, attemptsConstant(settings.throttler ?? "single")),
		...(has(settings, "session")
			? [
					`/** Signed out after this however active, or after the idle time without a request */
export const SESSION_ABSOLUTE_TTL = "14d";
export const SESSION_IDLE_TTL = "3d";`
				]
			: []),
		...(has(settings, "jwt")
			? [
					`/** Written into every access token and checked on every request */
export const ACCESS_TOKEN_ISSUER = "${settings.projectName}";
export const ACCESS_TOKEN_AUDIENCE = "${settings.projectName}-clients";
export const ACCESS_TOKEN_TTL = "15m";`
				]
			: []),
		...(redis
			? [
					`export const AuthRedisKey = {
  session: (id: string) => \`auth:session:\${id}\`,
  userSessions: (userId: string) => \`auth:user-sessions:\${userId}\`,
  refreshToken: (id: string) => \`auth:refresh-token:\${id}\`,
  refreshFamily: (familyId: string) => \`auth:refresh-family:\${familyId}\`,
  refreshRevoked: (familyId: string) => \`auth:refresh-revoked:\${familyId}\`,
  userRefreshFamilies: (userId: string) => \`auth:user-refresh-families:\${userId}\`,
  emailToken: (id: string, purpose: string) => \`auth:email-token:\${purpose}:\${id}\`,
  userEmailTokens: (userId: string, purpose: string) => \`auth:user-email-tokens:\${purpose}:\${userId}\`
} as const;`
				]
			: []),
		...(settings.demoAccounts
			? [
					`/** Created at startup outside production, with the password in DEMO_ACCOUNTS_PASSWORD */
export const DEMO_ACCOUNTS = [
  { email: "user@example.com"${settings.authorization ? ', roles: ["user"]' : ""} }${
		settings.authorization ? ',\n  { email: "admin@example.com", roles: ["user", "admin"] }' : ""
	}
] as const;`
				]
			: [])
	];
	const imports = when(
		settings.throttler === "tiered",
		'import { ThrottlerName } from "@/modules/throttler/throttler.constants";'
	);
	return { name: "auth.constants.ts", path: AUTH_DIR, content: [...imports, ...sections].join("\n\n") };
}

const userTemplate = (roles: boolean): GeneratedFile => ({
	name: "user.entity.ts",
	path: AUTH_DIR,
	content: roles
		? `
export type Role = "user" | "admin";

export class User {
  public id!: string;
  public email!: string;
  public roles!: Role[];
}
`.trim()
		: `
export class User {
  public id!: string;
  public email!: string;
}
`.trim()
});

/** Creates the account, and its welcome mail when the project sends mail */
function registration({ mails, transactionalMails }: AuthenticationSettings): { create: string; after: string } {
	if (transactionalMails) {
		return {
			create: `// Saved together: there is no account without its mail, nor a mail for an account that was not created
      return await this.dataSource.transaction(async (manager) => {
        const user = await this.users.within(manager).create(email, passwordHash);
        await this.mail.sendAfterCommit(manager, WelcomeMail, { to: user.email, data: { email: user.email } });
        return user;
      });`,
			after: ""
		};
	}
	if (!mails) return { create: "return await this.users.create(email, passwordHash);", after: "" };
	return {
		create: `const user = await this.users.create(email, passwordHash);
      void this.welcome(user);
      return user;`,
		after: `
  /** The account exists whatever happens to the mail, so the answer does not wait for it */
  private async welcome({ email }: User): Promise<void> {
    try {
      await this.mail.send(WelcomeMail, { to: email, data: { email } });
    } catch (error) {
      this.logger.error("A welcome mail was not sent", error);
    }
  }
`
	};
}

function credentialsServiceTemplate(settings: AuthenticationSettings): GeneratedFile {
	const { mails, transactionalMails, securityLog } = settings;
	const { create, after } = registration(settings);
	const logs = mails && !transactionalMails;
	const imports = [
		'import { PasswordHasher } from "@nestjs/authentication";',
		`import { ConflictException, Injectable${logs || securityLog ? ", Logger" : ""} } from "@nestjs/common";`,
		...when(transactionalMails, 'import { DataSource } from "typeorm";'),
		...when(securityLog, 'import { LogContext } from "@/modules/logger/logger.constants";'),
		...when(
			mails,
			'import { MailService } from "@/modules/mail/mail.service";',
			'import { WelcomeMail } from "./mails/welcome.mail";'
		),
		'import type { User } from "./user.entity";',
		'import { UsersRepository } from "./users.repository";'
	];
	const parameters = [
		"private readonly users: UsersRepository",
		"private readonly passwordHasher: PasswordHasher",
		...when(mails, "private readonly mail: MailService"),
		...when(transactionalMails, "private readonly dataSource: DataSource")
	];
	return {
		name: "credentials.service.ts",
		path: AUTH_DIR,
		content: `
${imports.join("\n")}

@Injectable()
export class CredentialsService {
  ${logs ? "private readonly logger = new Logger(CredentialsService.name);\n" : ""}${securityLog ? `${logs ? "  " : ""}private readonly security = new Logger(LogContext.Security);\n` : ""}${logs || securityLog ? "\n  " : ""}public constructor(
    ${parameters.join(",\n    ")}
  ) {}

  public async register(email: string, password: string): Promise<User> {
    if (await this.users.findByEmail(email)) throw new ConflictException("Email already registered");
    const passwordHash = await this.passwordHasher.hash(password);
    try {
      ${create}
    } catch (error) {
      // Two sign-ups at once with the same email: the second one finds the first
      if (await this.users.findByEmail(email)) throw new ConflictException("Email already registered");
      throw error;
    }
  }

  /** The user, or null for a wrong email or password; both take as long, so emails stay unguessable */
  public async verify(email: string, password: string): Promise<User | null> {
    const found = await this.users.findCredentials(email);
    const valid = await this.passwordHasher.verify(password, found?.passwordHash);
    if (!(valid && found)) {${
			securityLog
				? `
      // Never the email that was typed: people type their password in the wrong field
      this.security.warn({ message: "Sign-in refused", userId: found?.user.id });`
				: ""
		}
      return null;
    }
    // The cost settings changed since this hash was stored: upgrade it while the plaintext is at hand
    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.users.updatePasswordHash(found.user.id, await this.passwordHasher.hash(password));
    }
${securityLog ? `    this.security.log({ message: "Signed in", userId: found.user.id });\n` : ""}    return found.user;
  }
${after}}
`.trim()
	};
}

const IDENTIFY_IMPORT = 'import { identifyUser } from "@/modules/context/request-context";\n';

const sessionAuthTemplate = (context: boolean): GeneratedFile => ({
	name: "session-auth.provider.ts",
	path: AUTH_DIR,
	content: `
import { AuthenticationRegistry, SessionCookieProvider, type SessionRecord } from "@nestjs/authentication";
import { Injectable } from "@nestjs/common";
${context ? IDENTIFY_IMPORT : ""}import type { User } from "./user.entity";
import { UsersRepository } from "./users.repository";

/** Reads the session cookie on every request; a deleted user loses access at once, not when the session expires */
@Injectable()
export class SessionAuth extends SessionCookieProvider<User> {
  public constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry
  ) {
    super();
    registry.registerProvider(this);
  }

  public validate(session: SessionRecord) {
${context ? "    identifyUser(session.userId);\n" : ""}    return this.users.findById(session.userId);
  }
}
`.trim()
});

const jwtAuthTemplate = (afterSession: boolean, context: boolean): GeneratedFile => ({
	name: "jwt-auth.provider.ts",
	path: AUTH_DIR,
	content: `
import { AuthenticationRegistry, JwtBearerProvider, type JwtClaims } from "@nestjs/authentication";
import { Injectable } from "@nestjs/common";
${context ? IDENTIFY_IMPORT : ""}import type { User } from "./user.entity";
import { UsersRepository } from "./users.repository";

/** Verifies the Authorization: Bearer token (signature, exp, iss, aud) with the accessToken options, then loads the user */
@Injectable()
export class JwtAuth extends JwtBearerProvider<User> {
  public constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry
  ) {
    super();
    ${
			afterSession
				? "// After SessionAuth (order 0): a request without the cookie falls through to the bearer token\n    registry.registerProvider(this, { order: 1 });"
				: "registry.registerProvider(this);"
		}
  }

  /** null (the user was deleted) rejects the token */
  public validate({ sub }: JwtClaims) {
${context ? "    identifyUser(sub);\n" : ""}    return sub ? this.users.findById(sub) : null;
  }
}
`.trim()
});

function dtoFiles(jwt: boolean, mails: boolean): GeneratedFile[] {
	const refreshToken: GeneratedFile = {
		name: "refresh-token.dto.ts",
		path: DTO_DIR,
		content: `
import { IsString } from "class-validator";

export class RefreshTokenDto {
  @IsString()
  public refreshToken!: string;
}
`.trim()
	};
	return [
		{
			name: "sign-up.dto.ts",
			path: DTO_DIR,
			content: `
import { IsEmail, IsString, MaxLength, MinLength } from "class-validator";

export class SignUpDto {
  @IsEmail()
  public email!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  public password!: string;
}
`.trim()
		},
		{
			name: "sign-in.dto.ts",
			path: DTO_DIR,
			content: `
import { IsEmail, IsString } from "class-validator";

/** No length rule: a password set under an older rule must keep working */
export class SignInDto {
  @IsEmail()
  public email!: string;

  @IsString()
  public password!: string;
}
`.trim()
		},
		...(jwt ? [refreshToken] : []),
		...when(mails, ...passwordDtoFiles),
		{
			name: "index.ts",
			path: DTO_DIR,
			content: [
				...when(mails, 'export * from "./forgot-password.dto";'),
				...(jwt ? ['export * from "./refresh-token.dto";'] : []),
				...when(mails, 'export * from "./reset-password.dto";'),
				'export * from "./sign-in.dto";',
				'export * from "./sign-up.dto";'
			].join("\n")
		}
	];
}

/** Swagger UI sends the cookie by itself after sign-in; the token is pasted in the Authorize dialog */
export const authDocsBuilders = (methods: readonly AuthMethod[]): string[] => [
	...when(
		methods.includes("session"),
		'addCookieAuth("__Host-sid", undefined, "session")',
		'addSecurityRequirements("session")'
	),
	...when(methods.includes("jwt"), "addBearerAuth()", 'addSecurityRequirements("bearer")')
];

const THROTTLE = "\n  @Throttle(AUTH_ATTEMPTS)";
const THROTTLE_IMPORTS =
	'import { Throttle } from "@nestjs/throttler";\nimport { AUTH_ATTEMPTS } from "./auth.constants";\n';

/** With a session, sign-up and sign-in set the cookie; with JWT alone, they answer the tokens instead */
function authControllerTemplate(settings: AuthenticationSettings): GeneratedFile {
	const session = has(settings, "session");
	const anyone = settings.authorization ? "\n  @Can.Anyone()" : "";
	const result = session ? "User" : "IssuedTokens";
	const attempts = settings.throttler ? THROTTLE : "";
	const signIn = session
		? `await this.signInService.signIn(user.id, { method: "password" });
    return user;`
		: `return this.tokenService.issue(user.id, { method: "password", claims: { amr: ["pwd"] } });`;
	return {
		name: "auth.controller.ts",
		path: AUTH_DIR,
		content: `
import { CurrentUser, Public, ${session ? "SignInService" : "type IssuedTokens, TokenService"} } from "@nestjs/authentication";${settings.authorization ? '\nimport { Can } from "@nestjs/authorization";' : ""}
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UnauthorizedException,
  UsePipes,
  ValidationPipe
} from "@nestjs/common";
${attempts ? THROTTLE_IMPORTS : ""}import { CredentialsService } from "./credentials.service";
import { SignInDto, SignUpDto } from "./dto";
import type { User } from "./user.entity";

@Controller("auth")
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
export class AuthController {
  public constructor(
    private readonly credentials: CredentialsService,
    ${session ? "private readonly signInService: SignInService" : "private readonly tokenService: TokenService"}
  ) {}

  /** Signs the new user in: ${session ? "sets the HttpOnly session cookie on the response" : "answers an access token and a refresh token"} */
  @Public()
  @Post("sign-up")${attempts}
  public async signUp(@Body() body: SignUpDto): Promise<${result}> {
    const user = await this.credentials.register(body.email, body.password);
    ${signIn}
  }

  @Public()
  @Post("sign-in")
  @HttpCode(200)${attempts}
  public async signIn(@Body() body: SignInDto): Promise<${result}> {
    const user = await this.credentials.verify(body.email, body.password);
    if (!user) throw new UnauthorizedException("Invalid email or password");
    ${signIn}
  }
${
	session
		? `
  @Post("sign-out")
  @HttpCode(204)${anyone}
  public async signOut(): Promise<void> {
    await this.signInService.signOut();
  }
`
		: ""
}
  /** Who is signed in. Every route requires it, unless it is marked @Public() */
  @Get("me")${anyone}
  public me(@CurrentUser() user: User): User {
    return user;
  }
}
`.trim()
	};
}

/** Bearer tokens for clients without cookies: issued next to the session routes, or by sign-in when JWT is alone */
function tokensControllerTemplate(settings: AuthenticationSettings): GeneratedFile {
	const session = has(settings, "session");
	return {
		name: "tokens.controller.ts",
		path: AUTH_DIR,
		content: `
import { Public, TokenService } from "@nestjs/authentication";
import { Body, Controller, HttpCode, Post, ${session ? "UnauthorizedException, " : ""}UsePipes, ValidationPipe } from "@nestjs/common";
${session && settings.throttler ? THROTTLE_IMPORTS : ""}${session ? 'import { CredentialsService } from "./credentials.service";\nimport { RefreshTokenDto, SignInDto } from "./dto";' : 'import { RefreshTokenDto } from "./dto";'}

@Public()
@Controller("auth/token")
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
export class TokensController {
  public constructor(
    ${session ? "private readonly credentials: CredentialsService,\n    " : ""}private readonly tokenService: TokenService
  ) {}
${
	session
		? `
  /** For clients without cookies: an access token for the Authorization header, and a refresh token */
  @Post()
  @HttpCode(200)${settings.throttler ? THROTTLE : ""}
  public async issue(@Body() body: SignInDto) {
    const user = await this.credentials.verify(body.email, body.password);
    if (!user) throw new UnauthorizedException("Invalid email or password");
    // amr goes into this access token and into every refreshed one
    return this.tokenService.issue(user.id, { method: "password", claims: { amr: ["pwd"] } });
  }
`
		: ""
}
  /** Each refresh token works once; a reused one revokes its whole family (a thief and the app both hold it) */
  @Post("refresh")
  @HttpCode(200)
  public refresh(@Body() body: RefreshTokenDto) {
    return this.tokenService.refresh(body.refreshToken);
  }

  /** Signs the client out: its refresh token, and the tokens refreshed from it, stop working */
  @Post("revoke")
  @HttpCode(204)
  public async revoke(@Body() body: RefreshTokenDto): Promise<void> {
    await this.tokenService.revoke(body.refreshToken);
  }
}
`.trim()
	};
}

function demoAccountsTemplate(authorization: boolean): GeneratedFile {
	return {
		name: "demo-accounts.seeder.ts",
		path: AUTH_DIR,
		content: `
import { PasswordHasher } from "@nestjs/authentication";
import { Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common";
import { DEMO_ACCOUNTS } from "./auth.constants";
import { UsersRepository } from "./users.repository";

/** Accounts to try the API with; never created in production, nor without DEMO_ACCOUNTS_PASSWORD */
@Injectable()
export class DemoAccountsSeeder implements OnApplicationBootstrap {
  private readonly logger = new Logger(DemoAccountsSeeder.name);

  public constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher
  ) {}

  public async onApplicationBootstrap(): Promise<void> {
    const password = process.env.DEMO_ACCOUNTS_PASSWORD;
    if (process.env.NODE_ENV === "production" || !password) return;
    const passwordHash = await this.passwordHasher.hash(password);
    for (const account of DEMO_ACCOUNTS) {
      if (await this.users.findByEmail(account.email)) continue;
      await this.users.create(account.email, passwordHash${authorization ? ", [...account.roles]" : ""});
    }
    this.logger.log(\`Demo accounts: \${DEMO_ACCOUNTS.map(({ email }) => email).join(", ")} (password in DEMO_ACCOUNTS_PASSWORD)\`);
  }
}
`.trim()
	};
}

function moduleOptions(settings: AuthenticationSettings): string {
	const session = has(settings, "session");
	const jwt = has(settings, "jwt");
	const options = [
		...(settings.store === "memory"
			? [
					"// Sessions and refresh tokens in memory: lost on restart and not shared between instances. Register\n// stores (sessions, refreshTokens) in AuthenticationStorage before running more than one instance\nallowInMemoryStorage: true"
				]
			: []),
		...(session ? ["session: { absoluteTtl: SESSION_ABSOLUTE_TTL, idleTtl: SESSION_IDLE_TTL }"] : []),
		...(jwt
			? [
					`accessToken: {
  // HS256 with a secret of at least 32 bytes: the app both issues and verifies the tokens
  key: ${settings.withConfig ? "config.jwtSecret" : 'process.env.JWT_SECRET ?? ""'},
  issuer: ACCESS_TOKEN_ISSUER,
  audience: ACCESS_TOKEN_AUDIENCE,
  ttl: ACCESS_TOKEN_TTL
}`
				]
			: [])
	];
	if (settings.mails) {
		const url = settings.withConfig
			? "config.passwordResetUrl"
			: `process.env.${PASSWORD_RESET_URL.name} ?? "${PASSWORD_RESET_URL.value}"`;
		options.push(
			`// The page of your front-end that asks for the new password; the link adds ?token=\npasswordReset: { url: ${url} }`
		);
	}
	const body = `{\n${options.join(",\n")}\n}`;
	if (!(jwt || settings.mails)) return `AuthenticationModule.forRoot(${body})`;
	return settings.withConfig
		? `AuthenticationModule.forRootAsync({
  inject: [authConfig.KEY],
  useFactory: (config: AuthConfig) => (${body})
})`
		: `AuthenticationModule.forRootAsync({
  useFactory: () => (${body})
})`;
}

function moduleProviders(settings: AuthenticationSettings, session: boolean, jwt: boolean, redis: boolean): string[] {
	return [
		...when(needsRedisSessions(settings), "RedisSessionStore"),
		...when(redis && jwt, "RedisRefreshTokenStore"),
		...when(redis && settings.mails, "RedisEmailTokenStore"),
		...when(session, "SessionAuth"),
		...when(jwt, "JwtAuth"),
		"CredentialsService",
		"UsersRepository",
		...when(settings.mails, "AccountPasswordResetHandler"),
		...when(settings.demoAccounts, "DemoAccountsSeeder")
	];
}

function moduleImports(settings: AuthenticationSettings, session: boolean, jwt: boolean, redis: boolean): string[] {
	const constants = [
		...when(jwt, "ACCESS_TOKEN_AUDIENCE", "ACCESS_TOKEN_ISSUER", "ACCESS_TOKEN_TTL"),
		...when(session, "SESSION_ABSOLUTE_TTL", "SESSION_IDLE_TTL")
	];
	return [
		'import { AuthenticationModule } from "@nestjs/authentication";',
		...when(settings.authorization, 'import { AuthorizationModule } from "@nestjs/authorization";'),
		'import { Module } from "@nestjs/common";',
		...when((jwt || settings.mails) && settings.withConfig, 'import { type AuthConfig, authConfig } from "@/config";'),
		...when(constants.length > 0, `import { ${constants.join(", ")} } from "./auth.constants";`),
		...when(settings.mails, 'import { AccountPasswordResetHandler } from "./account-password-reset.handler";'),
		'import { AuthController } from "./auth.controller";',
		'import { CredentialsService } from "./credentials.service";',
		...when(settings.demoAccounts, 'import { DemoAccountsSeeder } from "./demo-accounts.seeder";'),
		...when(jwt, 'import { JwtAuth } from "./jwt-auth.provider";'),
		...when(settings.mails, 'import { PasswordController } from "./password.controller";'),
		...when(redis && settings.mails, 'import { RedisEmailTokenStore } from "./redis-email-token.store";'),
		...when(redis && jwt, 'import { RedisRefreshTokenStore } from "./redis-refresh-token.store";'),
		...when(needsRedisSessions(settings), 'import { RedisSessionStore } from "./redis-session.store";'),
		...when(session, 'import { SessionAuth } from "./session-auth.provider";'),
		...when(jwt, 'import { TokensController } from "./tokens.controller";'),
		...settings.users.module.importLines,
		'import { UsersRepository } from "./users.repository";'
	];
}

function authModuleTemplate(settings: AuthenticationSettings): GeneratedFile {
	const session = has(settings, "session");
	const jwt = has(settings, "jwt");
	const redis = settings.store === "redis";
	const imports = moduleImports(settings, session, jwt, redis);
	const providers = moduleProviders(settings, session, jwt, redis);
	const authorizationModule = settings.authorization
		? `,
// After AuthenticationModule: its guard sets the user that the policies read. Denies every handler without
// @Can(), @Can.Anyone() or @Public()
AuthorizationModule.forRoot()`
		: "";
	return {
		name: "auth.module.ts",
		path: AUTH_DIR,
		content: `
${imports.join("\n")}

@Module({
  imports: [
${settings.users.module.imports.map((line) => `${line},\n`).join("")}// Also registers a global guard: every route, resolver and gateway requires a signed-in user unless @Public()
${moduleOptions(settings)}${authorizationModule}
  ],
  controllers: [${["AuthController", ...when(settings.mails, "PasswordController"), ...when(jwt, "TokensController")].join(", ")}],
  providers: [
${providers.join(",\n")}
  ],
  exports: [UsersRepository]
})
export class AuthModule {}
`.trim()
	};
}

export function authenticationFiles(settings: AuthenticationSettings): GeneratedFile[] {
	const session = has(settings, "session");
	const jwt = has(settings, "jwt");
	const redis = settings.store === "redis";
	return [
		constantsTemplate(settings),
		userTemplate(settings.authorization),
		usersRepositoryTemplate(settings.authorization, settings.users, settings.transactionalMails),
		...settings.users.files,
		credentialsServiceTemplate(settings),
		...when(
			settings.mails,
			...accountMailFiles({
				throttled: settings.throttler !== undefined,
				securityLog: settings.securityLog,
				templateEngine: settings.mailTemplateEngine
			})
		),
		...when(redis && settings.mails, redisEmailTokenStoreTemplate),
		...(session ? [sessionAuthTemplate(settings.requestContext)] : []),
		...(jwt ? [jwtAuthTemplate(session, settings.requestContext), tokensControllerTemplate(settings)] : []),
		...when(needsRedisSessions(settings), redisSessionStoreTemplate),
		...(redis && jwt ? [redisRefreshTokenStoreTemplate] : []),
		...dtoFiles(jwt, settings.mails),
		authControllerTemplate(settings),
		...(settings.demoAccounts ? [demoAccountsTemplate(settings.authorization)] : []),
		authModuleTemplate(settings)
	];
}
