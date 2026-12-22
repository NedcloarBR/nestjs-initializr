import { parse } from "@formatjs/icu-messageformat-parser";
import enUS from "../../public/locales/en-US.json";
import ptBR from "../../public/locales/pt-BR.json";
import { moduleOptions } from "./module-options";
import { modules } from "./modules";

type Messages = { [key: string]: string | Messages };

function flatten(messages: Messages, prefix = ""): [string, string][] {
	return Object.entries(messages).flatMap(([key, value]) =>
		typeof value === "string" ? [[`${prefix}${key}`, value]] : flatten(value, `${prefix}${key}.`)
	);
}

const locales = { "en-US": enUS as Messages, "pt-BR": ptBR as Messages };

describe.each(Object.entries(locales))("%s messages", (_locale, messages) => {
	const keys = new Map(flatten(messages));

	// A literal "{" is an ICU placeholder: next-intl fails to format it and shows the key instead
	it.each([...keys])("%s is valid ICU", (_key, message) => {
		expect(() => parse(message)).not.toThrow();
	});

	it("names only choices that exist", () => {
		const prefix = "Generator.ModuleOptions.options.";
		const choices = new Set(
			Object.values(moduleOptions)
				.flat()
				.flatMap(({ name, choices }) =>
					choices.map(({ value }) => `${prefix}${name}.names.${value.replaceAll(".", "-")}`)
				)
		);

		expect([...keys.keys()].filter((key) => key.includes(".names.") && !choices.has(key))).toEqual([]);
	});

	it("describes every module and labels every option", () => {
		const missing = [
			...modules((key) => `Generator.${key}`)
				.map(({ description }) => description)
				.filter((key) => !keys.has(key)),
			...Object.values(moduleOptions)
				.flat()
				.map((option) => `Generator.ModuleOptions.options.${option.name}.label`)
				.filter((key) => !keys.has(key))
		];
		expect(missing).toEqual([]);
	});
});
