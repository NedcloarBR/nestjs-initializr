import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { type MailBody, type MailTemplateEngineName, mailBodyFile } from "../../mail/templates/index.js";
import { AUTH_DIR } from "./redis-stores.templates.js";

const MAILS_DIR = `${AUTH_DIR}/mails`;

/** Variable with the page of the front-end the reset link opens */
export const PASSWORD_RESET_URL = { name: "PASSWORD_RESET_URL", value: "http://localhost:3000/reset-password" };

/** The bodies of the account mails, written in the syntax of the template engine of the mail module */
const ACCOUNT_MAILS: MailBody[] = [
	{ name: "welcome", paragraphs: [["Hi,"], ["your account for ", { value: "email" }, " is ready. Welcome aboard!"]] },
	{
		name: "password-reset",
		paragraphs: [
			["Hi,"],
			["someone asked for a new password for your account."],
			["If it was you, choose it here: ", { link: "url" }],
			["The link works once, for ", { value: "minutes" }, " minutes."],
			["If you did not ask for it, ignore this mail: nothing changed."]
		]
	}
];

const mails: GeneratedFile[] = [
	{
		name: "welcome.mail.ts",
		path: MAILS_DIR,
		content: `
import type { Mailable } from "@nestjs/mail";

export interface Welcome {
  email: string;
}

/** Sent on sign-up */
export class WelcomeMail implements Mailable<Welcome> {
  public render({ email }: Welcome) {
    // The welcome template of src/assets/mail; the plain-text part is derived from the HTML
    return { subject: "Welcome!", template: "welcome", context: { email } };
  }
}
`.trim()
	},
	{
		name: "password-reset.mail.ts",
		path: MAILS_DIR,
		content: `
import type { Mailable } from "@nestjs/mail";

export interface PasswordReset {
  url: string;
  expiresAt: Date;
}

/** Sent by POST /auth/password/forgot, only to addresses that have an account */
export class PasswordResetMail implements Mailable<PasswordReset> {
  public render({ url, expiresAt }: PasswordReset) {
    const minutes = Math.round((expiresAt.getTime() - Date.now()) / 60_000);
    return { subject: "Reset your password", template: "password-reset", context: { url, minutes } };
  }
}
`.trim()
	}
];

const handlerTemplate = (securityLog: boolean): GeneratedFile => ({
	name: "account-password-reset.handler.ts",
	path: AUTH_DIR,
	content: `
import {
  AuthenticationRegistry,
  type PasswordResetAccount,
  PasswordResetHandler,
  type PasswordResetLink
} from "@nestjs/authentication";
import { Injectable${securityLog ? ", Logger" : ""} } from "@nestjs/common";
${securityLog ? 'import { LogContext } from "@/modules/logger/logger.constants";\n' : ""}import { MailService } from "@/modules/mail/mail.service";
import { PasswordResetMail } from "./mails/password-reset.mail";
import { UsersRepository } from "./users.repository";

/** What PasswordResetService needs from this application: the accounts, and a way to send the link */
@Injectable()
export class AccountPasswordResetHandler extends PasswordResetHandler {
  ${securityLog ? "private readonly security = new Logger(LogContext.Security);\n\n  " : ""}public constructor(
    private readonly users: UsersRepository,
    private readonly mail: MailService,
    registry: AuthenticationRegistry
  ) {
    super();
    registry.registerHandler("passwordReset", this);
  }

  public async findUser(email: string): Promise<PasswordResetAccount | null> {
    const found = await this.users.findCredentials(email);
    return found && { id: found.user.id, email: found.user.email, passwordHash: found.passwordHash };
  }

  public send({ email, url, expiresAt }: PasswordResetLink): Promise<void> {
    return this.mail.send(PasswordResetMail, { to: email, data: { url, expiresAt } });
  }

  public async updatePassword(userId: string, passwordHash: string): Promise<void> {
    await this.users.updatePasswordHash(userId, passwordHash);${
			securityLog ? '\n    this.security.log({ message: "Password reset by email", userId });' : ""
		}
  }
}
`.trim()
});

const controllerTemplate = (throttled: boolean): GeneratedFile => ({
	name: "password.controller.ts",
	path: AUTH_DIR,
	content: `
import { PasswordResetService, Public } from "@nestjs/authentication";
import { BadRequestException, Body, Controller, HttpCode, Post, UsePipes, ValidationPipe } from "@nestjs/common";
${throttled ? 'import { Throttle } from "@nestjs/throttler";\nimport { AUTH_ATTEMPTS } from "./auth.constants";\n' : ""}import { ForgotPasswordDto, ResetPasswordDto } from "./dto";

@Public()
@Controller("auth/password")
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
export class PasswordController {
  public constructor(private readonly passwordReset: PasswordResetService) {}

  /** Sends a link by email. The answer is the same for an address without an account, so nobody learns which exist */
  @Post("forgot")
  @HttpCode(202)${throttled ? "\n  @Throttle(AUTH_ATTEMPTS)" : ""}
  public forgot(@Body() body: ForgotPasswordDto): void {
    this.passwordReset.request(body.email);
  }

  /** Sets the new password with the token of the link, and signs the account out everywhere */
  @Post("reset")
  @HttpCode(204)${throttled ? "\n  @Throttle(AUTH_ATTEMPTS)" : ""}
  public async reset(@Body() body: ResetPasswordDto): Promise<void> {
    const changed = await this.passwordReset.reset(body.token, body.password);
    if (!changed) throw new BadRequestException("This link is invalid or has expired");
  }
}
`.trim()
});

export const passwordDtoFiles: GeneratedFile[] = [
	{
		name: "forgot-password.dto.ts",
		path: `${AUTH_DIR}/dto`,
		content: `
import { IsEmail } from "class-validator";

export class ForgotPasswordDto {
  @IsEmail()
  public email!: string;
}
`.trim()
	},
	{
		name: "reset-password.dto.ts",
		path: `${AUTH_DIR}/dto`,
		content: `
import { IsString, MaxLength, MinLength } from "class-validator";

export class ResetPasswordDto {
  /** The token parameter of the link */
  @IsString()
  public token!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  public password!: string;
}
`.trim()
	}
];

/** Links are one key each that expires with the link, plus the list of a user's, to drop the others after a reset */
export const redisEmailTokenStoreTemplate: GeneratedFile = {
	name: "redis-email-token.store.ts",
	path: AUTH_DIR,
	content: `
import {
  AuthenticationStorage,
  type EmailTokenPurpose,
  type EmailTokenRecord,
  type EmailTokenStore
} from "@nestjs/authentication";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { REDIS } from "@/database/redis/redis.constants";
import { AuthRedisKey } from "./auth.constants";

/** Anyone can ask for a link, so a user keeps only the latest ones */
const MAX_TOKENS_PER_USER = 10;

type StoredToken = Omit<EmailTokenRecord, "createdAt" | "expiresAt"> & { createdAt: string; expiresAt: string };

/** The links sent by email, one key each that expires with the link, plus a list per user */
@Injectable()
export class RedisEmailTokenStore implements EmailTokenStore {
  public constructor(
    @Inject(REDIS) private readonly redis: Redis,
    storage: AuthenticationStorage
  ) {
    storage.registerSource({ emailTokens: this });
  }

  public async saveEmailToken(record: EmailTokenRecord): Promise<void> {
    const { id, purpose, userId, createdAt, expiresAt } = record;
    // Relative to createdAt, so the clocks of the app and of Redis need not agree
    const ttl = Math.max(1, expiresAt.getTime() - createdAt.getTime());
    const userTokens = AuthRedisKey.userEmailTokens(userId, purpose);
    await this.redis
      .multi()
      .set(AuthRedisKey.emailToken(id, purpose), JSON.stringify(record), "PX", ttl)
      .zadd(userTokens, expiresAt.getTime(), id)
      .pexpire(userTokens, ttl)
      .exec();
    const oldest = await this.redis.zrange(userTokens, 0, -(MAX_TOKENS_PER_USER + 1));
    if (oldest.length === 0) return;
    await this.redis.del(...oldest.map((old) => AuthRedisKey.emailToken(old, purpose)));
    await this.redis.zrem(userTokens, ...oldest);
  }

  /** GETDEL: of two requests with the same link, one gets it */
  public async consumeEmailToken(id: string, purpose: EmailTokenPurpose): Promise<EmailTokenRecord | undefined> {
    const value = await this.redis.getdel(AuthRedisKey.emailToken(id, purpose));
    if (!value) return undefined;
    const stored = JSON.parse(value) as StoredToken;
    await this.redis.zrem(AuthRedisKey.userEmailTokens(stored.userId, purpose), id);
    return { ...stored, createdAt: new Date(stored.createdAt), expiresAt: new Date(stored.expiresAt) };
  }

  public async deleteUserEmailTokens(userId: string, purpose: EmailTokenPurpose): Promise<void> {
    const userTokens = AuthRedisKey.userEmailTokens(userId, purpose);
    const ids = await this.redis.zrange(userTokens, 0, -1);
    await this.redis.del(...ids.map((id) => AuthRedisKey.emailToken(id, purpose)), userTokens);
  }
}
`.trim()
};

/** The mails of the accounts, with the routes and the handler of the password reset */
export const accountMailFiles = ({
	throttled,
	securityLog,
	templateEngine
}: {
	throttled: boolean;
	securityLog: boolean;
	templateEngine: MailTemplateEngineName;
}): GeneratedFile[] => [
	...mails,
	...ACCOUNT_MAILS.map((body) => mailBodyFile(templateEngine, body)),
	handlerTemplate(securityLog),
	controllerTemplate(throttled)
];
