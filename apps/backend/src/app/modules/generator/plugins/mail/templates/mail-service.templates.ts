import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { when } from "../../../core/template-utils.js";
import type { UsageNote } from "../../../core/usage-notes.js";
import type { OutboxStoreName } from "../../outbox/templates/index.js";

export const MAIL_DIR = "src/modules/mail";

/** What a mail goes through before it leaves */
export interface MailDeliverySettings {
	/** Every mail is a job of BullMQ */
	queue: boolean;
	/** Mails can be saved in a transaction, and leave only if it commits */
	outbox: OutboxStoreName | undefined;
	/** The lines of a job have its name and an id */
	requestContext: boolean;
}

export const mailDeliveryConstants = ({ queue, outbox }: MailDeliverySettings): string[] => [
	...when(
		queue,
		`export const MAIL_QUEUE = "mail";
export const MAIL_JOB = "send";
/** Mails one instance sends at the same time */
export const MAIL_CONCURRENCY = 5;
/** Sent mails leave Redis at once: they carry addresses and links. Failed ones stay a week, to be looked at */
export const MAIL_JOB_OPTIONS = {
  attempts: 5,
  backoff: { type: "exponential", delay: 10_000 },
  removeOnComplete: true,
  removeOnFail: { age: 7 * 24 * 60 * 60 }
};`
	),
	...when(
		outbox !== undefined,
		`/** Renaming it orphans the mails already saved with it */
export const MAIL_TOPIC = "mail.send";`
	)
];

/** A rendered mail as JSON, and back: what waits in the queue or in the outbox */
const storedMailTemplate: GeneratedFile = {
	name: "stored-mail.ts",
	path: MAIL_DIR,
	content: `
import type { MailAddress, MailCalendar, MailMessage, MailSendOptions } from "@nestjs/mail";

interface StoredAttachment {
  filename?: string;
  contentType: string;
  cid?: string;
  /** In base64 */
  content: string;
}

/** A rendered mail as JSON, as it waits for its turn */
export interface StoredMail {
  /** The same in every attempt, so a provider that supports it never sends the mail twice */
  idempotencyKey: string;
  from: MailAddress;
  replyTo: MailAddress[];
  to: MailAddress[];
  cc: MailAddress[];
  bcc: MailAddress[];
  subject: string;
  html?: string;
  text?: string;
  headers: Record<string, string>;
  attachments: StoredAttachment[];
  calendar?: MailCalendar;
}

export function storeMail(message: MailMessage): StoredMail {
  return {
    idempotencyKey: message.messageId.replace(/[<>]/g, ""),
    from: message.from,
    replyTo: [...message.replyTo],
    to: [...message.to],
    cc: [...message.cc],
    bcc: [...message.bcc],
    subject: message.subject,
    html: message.html,
    text: message.text,
    headers: { ...message.headers },
    attachments: message.attachments.map(({ filename, contentType, cid, content }) => ({
      filename,
      contentType,
      cid,
      content: content.toString("base64")
    })),
    calendar: message.calendar
  };
}

export function restoreMail({ attachments, ...mail }: StoredMail): MailSendOptions {
  return {
    ...mail,
    attachments: attachments.map(({ content, ...attachment }) => ({
      ...attachment,
      content: Buffer.from(content, "base64")
    }))
  };
}
`.trim()
};

const processorTemplate = (requestContext: boolean): GeneratedFile => ({
	name: "mail.processor.ts",
	path: MAIL_DIR,
	content: `
import { OnWorkerEvent, Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { MailError, Mailer } from "@nestjs/mail";
import { type Job, UnrecoverableError } from "bullmq";
${requestContext ? 'import { runAsJob } from "@/modules/context/request-context";\n' : ""}import { MAIL_CONCURRENCY, MAIL_QUEUE } from "./mail.constants";
import { restoreMail, type StoredMail } from "./stored-mail";

/** Sends what MailService put in the queue */
@Processor(MAIL_QUEUE, { concurrency: MAIL_CONCURRENCY })
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  public constructor(private readonly mailer: Mailer) {
    super();
  }

${
	requestContext
		? `  public process(job: Job<StoredMail>): Promise<void> {
    return runAsJob("mail", () => this.deliver(job));
  }

  private async deliver({ data }: Job<StoredMail>): Promise<void> {
`
		: "  public async process({ data }: Job<StoredMail>): Promise<void> {\n"
}    try {
      // The queue does the retries, with longer waits than the mailer's own
      await this.mailer.send({ ...restoreMail(data), retry: false });
    } catch (error) {
      // Such as an address that does not exist: the next attempts would fail too
      if (error instanceof MailError && error.permanent) throw new UnrecoverableError(error.message);
      throw error;
    }
  }

  @OnWorkerEvent("failed")
  public onFailed(job: Job<StoredMail> | undefined, error: Error): void {
    this.logger.error(\`Mail \${job?.id} failed (attempt \${job?.attemptsMade}): \${error.message}\`);
  }
}
`.trim()
});

function sendMethod({ queue }: MailDeliverySettings): string {
	return queue
		? `
  /** Renders the mail and puts it in the queue, which retries it for minutes */
  public async send<M extends Mailable<never>>(
    mail: Type<M>,
    options: MailableRenderOptions<Parameters<M["render"]>[0]>
  ): Promise<void> {
    await this.enqueue(storeMail(await this.mailer.render(mail, options)));
  }
`
		: `
  /** Transient failures are retried 3 times with backoff; then it throws */
  public async send<M extends Mailable<never>>(
    mail: Type<M>,
    options: MailableSendOptions<Parameters<M["render"]>[0]>
  ): Promise<void> {
    await this.mailer.send(mail, options);
  }
`;
}

function outboxMethods({ queue, outbox }: MailDeliverySettings): string {
	const typeorm = outbox === "typeorm";
	return `
  /**
   * Saves the mail in your transaction: it leaves a moment after the commit, and never after a rollback.
   * ${
			typeorm
				? "Pass the EntityManager of dataSource.transaction()"
				: "Pass the handle of InMemoryOutboxStore.transaction(), or your database's once the outbox has a store on it"
		}
   */
  public async sendAfterCommit<M extends Mailable<never>>(
    transaction: ${typeorm ? "EntityManager" : "unknown"},
    mail: Type<M>,
    options: MailableRenderOptions<Parameters<M["render"]>[0]>
  ): Promise<void> {
    const payload = storeMail(await this.mailer.render(mail, options));
    await this.outbox.add(transaction, { topic: MAIL_TOPIC, payload });
  }

  /** Called by the outbox, which tries again when it throws */
  @OnOutboxMessage(MAIL_TOPIC, { consumer: "mail" })
  public async deliver(mail: StoredMail): Promise<void> {
    ${
			queue
				? "await this.enqueue(mail);"
				: `try {
      await this.mailer.send({ ...restoreMail(mail), retry: false });
    } catch (error) {
      // Such as an address that does not exist: straight to the dead letters
      if (error instanceof MailError && error.permanent) {
        throw new NonRetryableMessageError(error.message, { cause: error });
      }
      throw error;
    }`
		}
  }
`;
}

const ENQUEUE = `
  private async enqueue(mail: StoredMail): Promise<void> {
    await this.queue.add(MAIL_JOB, mail, { ...MAIL_JOB_OPTIONS, jobId: mail.idempotencyKey });
  }
`;

function serviceTemplate(settings: MailDeliverySettings): GeneratedFile {
	const { queue, outbox } = settings;
	const typeorm = outbox === "typeorm";
	const hasOutbox = outbox !== undefined;
	const constants = [...when(queue, "MAIL_JOB", "MAIL_JOB_OPTIONS", "MAIL_QUEUE"), ...when(hasOutbox, "MAIL_TOPIC")];
	const stored = [...when(hasOutbox && !queue, "restoreMail"), "type StoredMail", "storeMail"];
	const mailImports = [
		"type Mailable",
		...when(queue || outbox !== undefined, "type MailableRenderOptions"),
		...when(!queue, "type MailableSendOptions"),
		...when(outbox !== undefined && !queue, "MailError"),
		"Mailer"
	];
	const imports = [
		...when(queue, 'import { InjectQueue } from "@nestjs/bullmq";'),
		'import { Injectable, type Type } from "@nestjs/common";',
		`import { ${mailImports.join(", ")} } from "@nestjs/mail";`,
		...when(
			hasOutbox,
			`import { ${queue ? "" : "NonRetryableMessageError, "}OnOutboxMessage, Outbox } from "@nestjs/outbox";`
		),
		...when(queue, 'import type { Queue } from "bullmq";'),
		...when(typeorm, 'import type { EntityManager } from "typeorm";'),
		...when(constants.length > 0, `import { ${constants.join(", ")} } from "./mail.constants";`),
		...when(queue || hasOutbox, `import { ${stored.join(", ")} } from "./stored-mail";`)
	];
	const parameters = [
		"private readonly mailer: Mailer",
		...when(queue, "@InjectQueue(MAIL_QUEUE) private readonly queue: Queue<StoredMail>"),
		...when(hasOutbox, `private readonly outbox: Outbox${typeorm ? "<EntityManager>" : ""}`)
	];
	return {
		name: "mail.service.ts",
		path: MAIL_DIR,
		content: `
${imports.join("\n")}

/** How the rest of the application sends mail, whatever it goes through on the way out */
@Injectable()
export class MailService {
  public constructor(
    ${parameters.join(",\n    ")}
  ) {}
${sendMethod(settings)}${outbox ? outboxMethods(settings) : ""}${queue ? ENQUEUE : ""}}
`.trim()
	};
}

export const mailDeliveryFiles = (settings: MailDeliverySettings): GeneratedFile[] => [
	serviceTemplate(settings),
	...when(settings.queue || settings.outbox !== undefined, storedMailTemplate),
	...when(settings.queue, processorTemplate(settings.requestContext))
];

export function mailUsage({ queue, outbox }: MailDeliverySettings, extension: string): UsageNote {
	const route = queue ? " The mail goes through a BullMQ queue, which retries it." : "";
	const transaction = outbox
		? " Inside a transaction, call `sendAfterCommit(transaction, ...)`: the mail leaves only if it commits."
		: "";
	return {
		title: "Mail",
		text: `Write the template in \`src/assets/mail/receipt.${extension}\` and a class that fills it in.${route}${transaction}`,
		code: `
import { Injectable } from "@nestjs/common";
import type { Mailable } from "@nestjs/mail";
import { MailService } from "@/modules/mail/mail.service";

export class ReceiptMail implements Mailable<{ total: string }> {
  public render({ total }: { total: string }) {
    return { subject: "Your receipt", template: "receipt", context: { total } };
  }
}

@Injectable()
export class ReceiptsService {
  public constructor(private readonly mail: MailService) {}

  public send(address: string): Promise<void> {
    return this.mail.send(ReceiptMail, { to: address, data: { total: "$ 10" } });
  }
}`
	};
}
