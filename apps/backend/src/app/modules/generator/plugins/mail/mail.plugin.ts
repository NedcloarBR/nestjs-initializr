import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { hasQueueBoard } from "../bullmq/templates/index.js";
import { outboxStore } from "../outbox/outbox-store.js";
import {
	MAIL_DIR,
	MAIL_OUTBOX,
	MAIL_PROVIDERS,
	MAIL_TEMPLATE_ENGINES,
	type MailProvider,
	type MailTemplateEngineName,
	mailConfigNamespace,
	mailEnv,
	mailFiles,
	mailpitService,
	mailpitSmtpUrl,
	mailTemplateEngineSetup,
	mailUsage
} from "./templates/index.js";

/**
 * Mail Plugin - @nestjs/mail with HTML templates, behind a MailService the rest of the project calls
 *
 * With BullMQ every mail goes through a queue, and with the outbox a mail can be saved in a transaction; who sends it
 * writes the same code.  * MAIL_TRANSPORT picks how mail leaves: .eml files in var/mail or one of the chosen providers (SMTP is Mailpit in Docker)
 */
@Plugin({
	name: "mail",
	displayName: "Mail",
	description: "Sends mail with @nestjs/mail: SMTP, Resend, SendGrid, Postmark or SES, with HTML templates",
	priority: 400,
	options: {
		providers: { multiple: true, values: MAIL_PROVIDERS, default: ["smtp"] },
		templateEngine: { values: MAIL_TEMPLATE_ENGINES, default: "native" }
	}
})
export class MailPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("mail") ?? false;
	}

	protected onGenerate(): void {
		const selected = this.getOption<MailProvider[]>("providers");
		const withMailpit = this.withDocker && selected.includes("smtp");
		this.addPkg("@nestjs/mail");
		const templateEngine = this.getOption<MailTemplateEngineName>("templateEngine");
		const engine = mailTemplateEngineSetup(templateEngine);
		for (const name of engine.packages) this.addPkg(name);
		for (const name of engine.devPackages) this.addDevPkg(name);

		this.appendEnv(
			mailEnv(selected, withMailpit),
			`Mail: ${["file", ...selected].join(", ")}; SMTP_STARTTLS=never only for a relay on a trusted network`
		);
		if (withMailpit) {
			// Mailpit has no STARTTLS, and only the compose network reaches it
			this.addDocker({
				environment: [`SMTP_URL=${mailpitSmtpUrl("mailpit")}`, "SMTP_STARTTLS=never"],
				service: mailpitService
			});
		}
		if (this.withConfig) this.addConfigNamespace(mailConfigNamespace(selected));

		const queue = this.hasModule("bullmq");
		const outbox = outboxStore(this.ctx.metadata);
		const requestContext = this.hasRequestContext;
		const files = mailFiles({
			selected,
			withConfig: this.withConfig,
			queue,
			board: queue && hasQueueBoard(this.ctx.metadata),
			outbox,
			requestContext,
			templateEngine
		});
		for (const file of files) this.createFile(file.name, file.path, file.content);
		this.addUsage(mailUsage({ queue, outbox, requestContext }, engine.extension));
		this.useAssets();
		this.appendToFile("", ".gitignore", `\n# Mails written by MAIL_TRANSPORT=file\n${MAIL_OUTBOX}`);

		this.setConstants({ import: "MailerModule", from: `${MAIL_DIR}/mail.module` });
	}
}
