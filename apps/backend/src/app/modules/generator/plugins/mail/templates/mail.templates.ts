import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { SERVICE_PORTS } from "../../../../../constants/generated-services.js";
import type { ConfigNamespace } from "../../../core/config-namespaces.js";
import { COMPOSE_HARDENING, COMPOSE_LOGGING, type ComposeService } from "../../../core/docker-contributions.js";
import { when } from "../../../core/template-utils.js";
import {
	MAIL_DIR,
	type MailDeliverySettings,
	mailDeliveryConstants,
	mailDeliveryFiles
} from "./mail-service.templates.js";
import { type MailTemplateEngineName, mailTemplateEngineSetup } from "./template-engines.templates.js";

/** Where MAIL_TRANSPORT=file writes the mails, relative to the working directory */
export const MAIL_OUTBOX = "var/mail";

/** Services the generated project can send through; writing .eml files is always available, for development */
export const MAIL_PROVIDERS = ["smtp", "resend", "sendgrid", "postmark", "ses"] as const;
export type MailProvider = (typeof MAIL_PROVIDERS)[number];

interface ProviderSpec {
	transportClass: string;
	/** Members of the environment class of the config namespace */
	environment: string;
	/** Properties of the config namespace, and the variables the module reads without the config module */
	config: Record<string, string>;
	/** Lines of .env */
	env: string[];
	/** Body of the `case` of the transport */
	transport: string;
}

const providers: Record<MailProvider, ProviderSpec> = {
	smtp: {
		transportClass: "SmtpTransport",
		environment: `
  @IsOptional()
  @IsString()
  public SMTP_URL?: string;

  @IsOptional()
  @IsIn(SMTP_START_TLS)
  public SMTP_STARTTLS?: SmtpStartTls;`,
		config: { smtpUrl: "SMTP_URL", smtpStartTls: "SMTP_STARTTLS" },
		env: ["SMTP_URL="],
		transport: `return new SmtpTransport({
        url: required(options.smtpUrl, "SMTP_URL"),
        pool: true,
        // A server without STARTTLS is refused, except on localhost; "never" only for a relay on a trusted network
        ...(options.smtpStartTls && { startTls: startTls(options.smtpStartTls) })
      });`
	},
	resend: {
		transportClass: "ResendTransport",
		environment: `
  @IsOptional()
  @IsString()
  public RESEND_API_KEY?: string;`,
		config: { resendApiKey: "RESEND_API_KEY" },
		env: ["RESEND_API_KEY="],
		transport: 'return new ResendTransport({ apiKey: required(options.resendApiKey, "RESEND_API_KEY") });'
	},
	sendgrid: {
		transportClass: "SendGridTransport",
		environment: `
  @IsOptional()
  @IsString()
  public SENDGRID_API_KEY?: string;`,
		config: { sendgridApiKey: "SENDGRID_API_KEY" },
		env: ["SENDGRID_API_KEY="],
		transport: 'return new SendGridTransport({ apiKey: required(options.sendgridApiKey, "SENDGRID_API_KEY") });'
	},
	postmark: {
		transportClass: "PostmarkTransport",
		environment: `
  @IsOptional()
  @IsString()
  public POSTMARK_SERVER_TOKEN?: string;`,
		config: { postmarkServerToken: "POSTMARK_SERVER_TOKEN" },
		env: ["POSTMARK_SERVER_TOKEN="],
		transport:
			'return new PostmarkTransport({ serverToken: required(options.postmarkServerToken, "POSTMARK_SERVER_TOKEN") });'
	},
	ses: {
		transportClass: "SesTransport",
		environment: `
  @IsOptional()
  @IsString()
  public AWS_REGION?: string;

  @IsOptional()
  @IsString()
  public AWS_ACCESS_KEY_ID?: string;

  @IsOptional()
  @IsString()
  public AWS_SECRET_ACCESS_KEY?: string;`,
		config: {},
		env: ["AWS_REGION=", "AWS_ACCESS_KEY_ID=", "AWS_SECRET_ACCESS_KEY="],
		// Reads AWS_REGION and the credentials of the environment, or of the role of the machine
		transport: "return new SesTransport();"
	}
};

/** Catches every mail sent over SMTP and shows it on http://localhost:8025; keeps nothing between restarts */
export const mailpitService: ComposeService = {
	name: "mailpit",
	definition: `
    image: axllent/mailpit:v1.35.1
    restart: unless-stopped
    user: "1000:1000"
    read_only: true
${COMPOSE_HARDENING}
    ports:
      - "127.0.0.1:\${MAILPIT_SMTP_PORT:-${SERVICE_PORTS.mailpitSmtp}}:${SERVICE_PORTS.mailpitSmtp}"
      - "127.0.0.1:\${MAILPIT_UI_PORT:-${SERVICE_PORTS.mailpitUi}}:${SERVICE_PORTS.mailpitUi}"
    tmpfs:
      - /tmp
    healthcheck:
      test: ["CMD", "/mailpit", "readyz"]
      interval: 10s
      timeout: 5s
      start_period: 10s
      retries: 5
    mem_limit: 128m
    pids_limit: 100
${COMPOSE_LOGGING}`
};

export const mailpitSmtpUrl = (host: string) => `smtp://${host}:${SERVICE_PORTS.mailpitSmtp}`;

/** Variables of .env: the transport defaults to Mailpit with Docker and to files without it */
export function mailEnv(selected: readonly MailProvider[], withMailpit: boolean): string[] {
	const lines = selected.flatMap((provider) => providers[provider].env);
	return [
		`MAIL_TRANSPORT=${withMailpit ? "smtp" : "file"}`,
		'MAIL_FROM="App <app@example.com>"',
		...lines.map((line) => (withMailpit && line === "SMTP_URL=" ? `SMTP_URL=${mailpitSmtpUrl("localhost")}` : line)),
		...(withMailpit
			? [`MAILPIT_SMTP_PORT=${SERVICE_PORTS.mailpitSmtp}`, `MAILPIT_UI_PORT=${SERVICE_PORTS.mailpitUi}`]
			: [])
	];
}

const configKeys = (selected: readonly MailProvider[]) =>
	Object.entries(
		Object.assign({}, ...selected.map((provider) => providers[provider].config)) as Record<string, string>
	);

export interface MailSettings extends MailDeliverySettings {
	selected: readonly MailProvider[];
	withConfig: boolean;
	/** The queue shows up in Bull Board */
	board: boolean;
	templateEngine: MailTemplateEngineName;
}

function constantsTemplate(settings: MailSettings): GeneratedFile {
	const { selected } = settings;
	const delivery = mailDeliveryConstants(settings);
	return {
		name: "mail.constants.ts",
		path: MAIL_DIR,
		content: `
/** Where MAIL_TRANSPORT=file writes the mails, as .eml files any mail client opens */
export const MAIL_OUTBOX_DIR = "${MAIL_OUTBOX}";

/** How mail leaves the app, chosen with MAIL_TRANSPORT */
export const MAIL_TRANSPORTS = ${JSON.stringify(["file", ...selected])} as const;
export type MailTransportName = (typeof MAIL_TRANSPORTS)[number];
${
	selected.includes("smtp")
		? `
export const SMTP_START_TLS = ["required", "opportunistic", "never"] as const;
export type SmtpStartTls = (typeof SMTP_START_TLS)[number];
`
		: ""
}${delivery.length > 0 ? `\n${delivery.join("\n\n")}\n` : ""}`.trim()
	};
}

export function mailConfigNamespace(selected: readonly MailProvider[]): ConfigNamespace {
	const smtp = selected.includes("smtp");
	return {
		name: "mail",
		validators: ["IsIn", "IsNotEmpty", "IsOptional", "IsString"],
		imports: [
			`import { MAIL_TRANSPORTS, type MailTransportName${smtp ? ", SMTP_START_TLS, type SmtpStartTls" : ""} } from "@/modules/mail/mail.constants";`
		],
		environment: `
  @IsOptional()
  @IsIn(MAIL_TRANSPORTS)
  public MAIL_TRANSPORT?: MailTransportName;

  @IsString()
  @IsNotEmpty()
  public MAIL_FROM!: string;
${selected.map((provider) => providers[provider].environment).join("\n")}
`,
		config: [
			'transport: env.MAIL_TRANSPORT ?? "file"',
			"from: env.MAIL_FROM",
			...configKeys(selected).map(([key, variable]) => `${key}: env.${variable}`)
		].join(",\n")
	};
}

function mailModuleTemplate(settings: MailSettings): GeneratedFile {
	const { withConfig, selected, queue, board } = settings;
	const engine = mailTemplateEngineSetup(settings.templateEngine);
	const options = withConfig
		? {
				imports: 'import { type MailConfig, mailConfig } from "@/config";',
				factory: `inject: [mailConfig.KEY],
      useFactory: (config: MailConfig) => ({
        transport: mailTransport(config),`,
				from: "config.from"
			}
		: {
				imports: "",
				factory: `useFactory: () => ({
        transport: mailTransport({
          transport: process.env.MAIL_TRANSPORT ?? "file",
          ${configKeys(selected)
						.map(([key, variable]) => `${key}: process.env.${variable}`)
						.join(",\n          ")}
        }),`,
				from: 'process.env.MAIL_FROM ?? "App <app@example.com>"'
			};
	const imports = [
		...engine.imports,
		...when(
			board,
			'import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";',
			'import { BullBoardModule } from "@bull-board/nestjs";'
		),
		...when(queue, 'import { BullModule } from "@nestjs/bullmq";'),
		'import { Global, Module } from "@nestjs/common";',
		`import { ${settings.templateEngine === "native" ? "FileTemplateEngine, " : ""}MailModule } from "@nestjs/mail";`,
		...when(withConfig, options.imports),
		...when(
			queue,
			'import { MAIL_QUEUE } from "./mail.constants";',
			'import { MailProcessor } from "./mail.processor";'
		),
		'import { MailService } from "./mail.service";',
		'import { mailTransport } from "./mail.transport";'
	];
	const queueImports = [
		...when(queue, "BullModule.registerQueue({ name: MAIL_QUEUE })"),
		...when(board, "BullBoardModule.forFeature({ name: MAIL_QUEUE, adapter: BullMQAdapter })")
	];
	return {
		name: "mail.module.ts",
		path: MAIL_DIR,
		content: `
${imports.join("\n")}

/** Any provider can inject MailService. Mails are classes whose render() picks a file of src/assets/mail */
@Global()
@Module({
  imports: [
    ${queueImports.map((entry) => `${entry},\n    `).join("")}    MailModule.forRootAsync({
      // Runs at startup: a bad MAIL_TRANSPORT or a missing key stops the app there, not at the first mail
      ${options.factory}
        // Files of src/assets/mail (nest-cli.json copies them), wrapped in the layout
        templates: ${engine.instance},
        from: ${options.from}
      })
    })
  ],
  providers: [MailService${queue ? ", MailProcessor" : ""}],
  exports: [MailService]
})
export class MailerModule {}
`.trim()
	};
}

function transportTemplate(withConfig: boolean, selected: readonly MailProvider[]): GeneratedFile {
	const keys = configKeys(selected).map(([key]) => key);
	const classes = ["FileMailTransport", "type MailTransport", ...selected.map((p) => providers[p].transportClass)].sort(
		(a, b) => a.replace("type ", "").localeCompare(b.replace("type ", ""))
	);
	const constants = [
		"MAIL_OUTBOX_DIR",
		"MAIL_TRANSPORTS",
		...(selected.includes("smtp") ? ["SMTP_START_TLS", "type SmtpStartTls"] : [])
	];
	const needsRequired = selected.some((provider) => provider !== "ses");
	const optionsType = withConfig
		? `type MailTransportOptions = Pick<MailConfig, ${["transport", ...keys].map((key) => `"${key}"`).join(" | ")}>;`
		: `interface MailTransportOptions {\n  transport: string;\n${keys.map((key) => `  ${key}?: string;`).join("\n")}\n}`;

	return {
		name: "mail.transport.ts",
		path: MAIL_DIR,
		content: `
import { ${classes.join(", ")} } from "@nestjs/mail";


${withConfig ? 'import type { MailConfig } from "@/config";\n' : ""}import { ${constants.join(", ")} } from "./mail.constants";

${optionsType}

/** file in development (.eml files to open in any mail client), a provider in production */
export function mailTransport(options: MailTransportOptions): MailTransport {
  switch (options.transport) {
    case "file":
      return new FileMailTransport({ directory: MAIL_OUTBOX_DIR });
${selected.map((provider) => `    case "${provider}":\n      ${providers[provider].transport}`).join("\n")}
    default:
      throw new Error(\`MAIL_TRANSPORT must be one of \${MAIL_TRANSPORTS.join(", ")} (got "\${options.transport}")\`);
  }
}
${
	needsRequired
		? `
function required(value: string | undefined, name: string): string {
  if (!value) throw new Error(\`\${name} is required for this MAIL_TRANSPORT\`);
  return value;
}
`
		: ""
}${
	selected.includes("smtp")
		? `
function startTls(value: string): SmtpStartTls {
  const mode = SMTP_START_TLS.find((item) => item === value);
  if (!mode) throw new Error(\`SMTP_STARTTLS must be one of \${SMTP_START_TLS.join(", ")} (got "\${value}")\`);
  return mode;
}
`
		: ""
}`.trim()
	};
}

export function mailFiles(settings: MailSettings): GeneratedFile[] {
	return [
		constantsTemplate(settings),
		mailModuleTemplate(settings),
		transportTemplate(settings.withConfig, settings.selected),
		...mailDeliveryFiles(settings),
		...mailTemplateEngineSetup(settings.templateEngine).files
	];
}
