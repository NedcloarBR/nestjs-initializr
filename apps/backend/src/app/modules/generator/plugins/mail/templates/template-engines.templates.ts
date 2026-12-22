import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { DevNpmPackageKey, NpmPackageKey } from "../../../../../constants/packages/index.js";
import { ASSETS_DIR } from "../../../core/project-layout.js";
import type { MetadataDTO } from "../../../dtos/metadata.dto.js";
import { MAIL_DIR } from "./mail-service.templates.js";

/** Shared with every module that sends mail: authentication writes its own templates here too */
export const MAIL_TEMPLATES_DIR = `${ASSETS_DIR}/mail`;

/** What turns the files of src/assets/mail into HTML. MJML is left out: its parser has a denial of service fixed only in a major it does not accept */
export const MAIL_TEMPLATE_ENGINES = ["native", "handlebars", "ejs", "pug"] as const;
export type MailTemplateEngineName = (typeof MAIL_TEMPLATE_ENGINES)[number];

/** The engine of the mail module, for the plugins that write templates of their own */
export const mailTemplateEngine = ({ moduleOptions }: MetadataDTO): MailTemplateEngineName =>
	(moduleOptions?.mail?.templateEngine as MailTemplateEngineName | undefined) ?? "native";

/** A sentence of a mail: text, a value of the context, or a link whose address is a value of the context */
type Segment = string | { value: string } | { link: string };

/** A mail written once, rendered in the syntax of each engine */
export interface MailBody {
	name: string;
	paragraphs: Segment[][];
}

interface Engine {
	extension: string;
	packages: NpmPackageKey[];
	devPackages: DevNpmPackageKey[];
	/** `templates:` of MailModule.forRootAsync() */
	instance: string;
	imports: string[];
	files: GeneratedFile[];
	paragraph: (segments: Segment[]) => string;
	/** The whole file of a mail, from its paragraphs */
	document: (paragraphs: string[]) => string;
	layout: string;
	signature: string;
}

const CACHE_IN_PRODUCTION = 'process.env.NODE_ENV === "production"';

const mustache = (segment: Segment) => {
	if (typeof segment === "string") return segment;
	if ("value" in segment) return `{{ ${segment.value} }}`;
	return `<a href="{{ ${segment.link} }}">{{ ${segment.link} }}</a>`;
};

const ejsSegment = (segment: Segment) => {
	if (typeof segment === "string") return segment;
	if ("value" in segment) return `<%= ${segment.value} %>`;
	return `<a href="<%= ${segment.link} %>"><%= ${segment.link} %></a>`;
};

const pugSegment = (segment: Segment) => {
	if (typeof segment === "string") return segment;
	if ("value" in segment) return `#{${segment.value}}`;
	return `#[a(href=${segment.link})= ${segment.link}]`;
};

/** Finds `<name>.<locale>.<ext>`, then `<name>.<language>.<ext>`, then `<name>.<ext>`, as FileTemplateEngine does */
const templateLookup = (extension: string) => `
const DIR = join(ASSETS_DIR, "mail");

/** \`welcome\` for pt-BR: welcome.pt-BR.${extension}, welcome.pt.${extension}, then welcome.${extension} */
function templateFile(name: string, locale: string | undefined): string {
  const candidates = locale ? [\`\${name}.\${locale}\`, \`\${name}.\${locale.split("-")[0]}\`, name] : [name];
  const found = candidates.map((candidate) => join(DIR, \`\${candidate}.${extension}\`)).find((file) => existsSync(file));
  if (!found) throw new Error(\`No mail template \${name}.${extension} in \${DIR}\`);
  return found;
}`;

const handlebarsEngine: GeneratedFile = {
	name: "handlebars-template.engine.ts",
	path: MAIL_DIR,
	content: `
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { MailTemplateEngine, type MailTemplateRenderOptions } from "@nestjs/mail";
import Handlebars from "handlebars";
import { ASSETS_DIR } from "@/common/assets";
import { mailHelpers } from "./mail.helpers";
${templateLookup("hbs")}

/** Handlebars with the helpers of mail.helpers.ts; every file of partials/ is a partial ({{> signature}}) */
export class HandlebarsTemplateEngine extends MailTemplateEngine {
  private readonly handlebars = Handlebars.create();
  private readonly compiled = new Map<string, Handlebars.TemplateDelegate>();
  private partialsLoaded = false;

  public constructor(private readonly cache: boolean) {
    super();
    this.handlebars.registerHelper(mailHelpers);
  }

  public render(name: string, context: object, { locale }: MailTemplateRenderOptions) {
    this.loadPartials();
    const body = this.template(templateFile(name, locale))(context);
    return this.template(templateFile("layout", locale))({ ...context, body });
  }

  private template(file: string): Handlebars.TemplateDelegate {
    const cached = this.cache ? this.compiled.get(file) : undefined;
    if (cached) return cached;
    const template = this.handlebars.compile(readFileSync(file, "utf8"), { strict: true });
    this.compiled.set(file, template);
    return template;
  }

  private loadPartials(): void {
    if (this.cache && this.partialsLoaded) return;
    const folder = join(DIR, "partials");
    for (const file of existsSync(folder) ? readdirSync(folder) : []) {
      this.handlebars.registerPartial(basename(file, ".hbs"), readFileSync(join(folder, file), "utf8"));
    }
    this.partialsLoaded = true;
  }
}
`.trim()
};

const handlebarsHelpers: GeneratedFile = {
	name: "mail.helpers.ts",
	path: MAIL_DIR,
	content: `
import type { HelperOptions } from "handlebars";

/** Handlebars passes its options as the last argument: an optional parameter that was left out arrives as them */
const given = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

/** Helpers of every mail template. Add yours here: {{ name value "argument" }} */
export const mailHelpers = {
  /** {{ date expiresAt }} or {{ date expiresAt "pt-BR" }} */
  date: (value: Date | string | number, locale?: string | HelperOptions) =>
    new Intl.DateTimeFormat(given(locale) ?? "en-US", { dateStyle: "long" }).format(new Date(value)),
  /** {{ currency total "BRL" "pt-BR" }} */
  currency: (value: number, currency: string, locale?: string | HelperOptions) =>
    new Intl.NumberFormat(given(locale) ?? "en-US", { style: "currency", currency }).format(value),
  /** {{ uppercase name }} */
  uppercase: (value: unknown) => String(value).toUpperCase()
};
`.trim()
};

const ejsEngine: GeneratedFile = {
	name: "ejs-template.engine.ts",
	path: MAIL_DIR,
	content: `
import { existsSync } from "node:fs";
import { join } from "node:path";
import { MailTemplateEngine, type MailTemplateRenderOptions } from "@nestjs/mail";
// biome-ignore lint/correctness/noUnresolvedImports: a CommonJS package, whose exports are its default export in ES modules
import ejs from "ejs";
import { ASSETS_DIR } from "@/common/assets";
${templateLookup("ejs")}

/** EJS: JavaScript inside <% %>, <%= %> escapes and <%- %> does not. include("partials/signature") reads partials/ */
export class EjsTemplateEngine extends MailTemplateEngine {
  public constructor(private readonly cache: boolean) {
    super();
  }

  public async render(name: string, context: object, { locale }: MailTemplateRenderOptions) {
    const options = { cache: this.cache };
    const body = await ejs.renderFile(templateFile(name, locale), context, options);
    return ejs.renderFile(templateFile("layout", locale), { ...context, body }, options);
  }
}
`.trim()
};

const pugEngine: GeneratedFile = {
	name: "pug-template.engine.ts",
	path: MAIL_DIR,
	content: `
import { existsSync } from "node:fs";
import { join } from "node:path";
import { MailTemplateEngine, type MailTemplateRenderOptions } from "@nestjs/mail";
// biome-ignore lint/correctness/noUnresolvedImports: a CommonJS package, whose exports are its default export in ES modules
import pug from "pug";
import { ASSETS_DIR } from "@/common/assets";
${templateLookup("pug")}

/** Pug: each mail extends layout.pug and fills its content block; #{value} escapes, !{value} does not */
export class PugTemplateEngine extends MailTemplateEngine {
  public constructor(private readonly cache: boolean) {
    super();
  }

  public render(name: string, context: object, { locale }: MailTemplateRenderOptions) {
    return pug.renderFile(templateFile(name, locale), { ...context, cache: this.cache, basedir: DIR });
  }
}
`.trim()
};

const html = (body: string) => `<!doctype html>\n<html lang="en">\n  <body>\n    ${body}\n  </body>\n</html>\n`;

const ENGINES: Record<MailTemplateEngineName, Engine> = {
	native: {
		extension: "html",
		packages: [],
		devPackages: [],
		instance: `new FileTemplateEngine({
          dir: join(ASSETS_DIR, "mail"),
          layout: "layout",
          // Outside production every mail reads the files again, so edits show up without a restart
          cache: ${CACHE_IN_PRODUCTION}
        })`,
		imports: ['import { join } from "node:path";', 'import { ASSETS_DIR } from "@/common/assets";'],
		files: [],
		paragraph: (segments) => `<p>${segments.map(mustache).join("")}</p>`,
		document: (paragraphs) => `${paragraphs.join("\n")}\n`,
		layout: html("{{{ body }}} {{> signature}}"),
		signature: "<p>The team</p>\n"
	},
	handlebars: {
		extension: "hbs",
		packages: ["handlebars"],
		devPackages: [],
		instance: `new HandlebarsTemplateEngine(${CACHE_IN_PRODUCTION})`,
		imports: ['import { HandlebarsTemplateEngine } from "./handlebars-template.engine";'],
		files: [handlebarsEngine, handlebarsHelpers],
		paragraph: (segments) => `<p>${segments.map(mustache).join("")}</p>`,
		document: (paragraphs) => `${paragraphs.join("\n")}\n`,
		layout: html("{{{ body }}} {{> signature}}"),
		signature: "<p>The team</p>\n"
	},
	ejs: {
		extension: "ejs",
		packages: ["ejs"],
		devPackages: ["@types/ejs"],
		instance: `new EjsTemplateEngine(${CACHE_IN_PRODUCTION})`,
		imports: ['import { EjsTemplateEngine } from "./ejs-template.engine";'],
		files: [ejsEngine],
		paragraph: (segments) => `<p>${segments.map(ejsSegment).join("")}</p>`,
		document: (paragraphs) => `${paragraphs.join("\n")}\n`,
		layout: html('<%- body %>\n    <%- include("partials/signature") %>'),
		signature: "<p>The team</p>\n"
	},
	pug: {
		extension: "pug",
		packages: ["pug"],
		devPackages: ["@types/pug"],
		instance: `new PugTemplateEngine(${CACHE_IN_PRODUCTION})`,
		imports: ['import { PugTemplateEngine } from "./pug-template.engine";'],
		files: [pugEngine],
		paragraph: (segments) => `  p ${segments.map(pugSegment).join("")}`,
		document: (paragraphs) => `extends layout\n\nblock content\n${paragraphs.join("\n")}\n`,
		layout: 'doctype html\nhtml(lang="en")\n  body\n    block content\n    include partials/signature\n',
		signature: "p The team\n"
	}
};

export const mailTemplateEngineSetup = (engine: MailTemplateEngineName) => {
	const { packages, devPackages, instance, imports, files, extension, layout, signature } = ENGINES[engine];
	return {
		packages,
		devPackages,
		instance,
		imports,
		extension,
		files: [
			...files,
			{ name: `layout.${extension}`, path: MAIL_TEMPLATES_DIR, content: layout },
			{ name: `signature.${extension}`, path: `${MAIL_TEMPLATES_DIR}/partials`, content: signature }
		]
	};
};

/** `<name>.<extension>` of src/assets/mail in the syntax of the engine */
export function mailBodyFile(engine: MailTemplateEngineName, { name, paragraphs }: MailBody): GeneratedFile {
	const { extension, paragraph, document } = ENGINES[engine];
	return { name: `${name}.${extension}`, path: MAIL_TEMPLATES_DIR, content: document(paragraphs.map(paragraph)) };
}
