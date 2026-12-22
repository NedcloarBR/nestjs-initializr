import { useLocale, useTranslations } from "next-intl";
import { useController, useFormContext } from "react-hook-form";
import { loggerTitles } from "@/constants/loggers";
import {
	findMissingRequirements,
	findRequiredOption,
	getOptionChoices,
	isOptionShown,
	listChoices,
	type ModuleOption,
	type ModuleOptionChoice,
	type ModuleOptionValues,
	type OptionsOwner
} from "@/constants/module-options";
import { getModuleTitle } from "@/constants/modules";
import { mainTypeLabels } from "@/constants/nest-versions";
import { useChoiceContext } from "@/hooks/use-choice-context";
import { useChoiceLabel } from "@/hooks/use-choice-label";
import {
	Button,
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	Icon,
	Label
} from "../ui";

interface Props {
	module: OptionsOwner;
	title: string;
	options: ModuleOption[];
	isOpen: boolean;
	onOpenChange: (isOpen: boolean) => void;
}

function ChoiceIcon({ icon }: { icon: NonNullable<ModuleOptionChoice["icon"]> }) {
	if ("subfolder" in icon) return <Icon {...icon} className="size-8 shrink-0 object-contain" />;
	const Generic = icon;
	return <Generic aria-hidden className="text-muted-foreground size-8 shrink-0 p-1" />;
}

export function ModuleOptionsDialog({ module, title, options, isOpen, onOpenChange }: Props) {
	const t = useTranslations("Generator.ModuleOptions");
	const languageNames = new Intl.DisplayNames([useLocale()], { type: "language" });
	const { control } = useFormContext();
	const { field } = useController({ name: "moduleOptions", control });
	const context = useChoiceContext();
	const choiceLabel = useChoiceLabel();
	const values: ModuleOptionValues = field.value ?? {};

	function choose(option: ModuleOption, value: string) {
		const current = getOptionChoices(module, option, values, context);
		if (!option.multiple) {
			save(option, value);
			return;
		}
		const updated = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
		// Unless the option is optional, the last choice stays selected
		if (option.optional || updated.length > 0) save(option, updated);
	}

	function save(option: ModuleOption, value: string | string[]) {
		field.onChange({ ...values, [module]: { ...values[module], [option.name]: value } });
	}

	function describeRequiredOption({ option: requirement }: ModuleOptionChoice): string {
		const required = requirement && findRequiredOption(requirement);
		if (!required) return "";
		const { option, choices } = required;
		const details = {
			place: requirement.module === module ? "here" : "other",
			module: getModuleTitle(requirement.module),
			option: t(`options.${option.name}.label`)
		};
		if (choices.length === option.choices.length) return t("optionEmpty", details);
		return t("optionMissing", {
			...details,
			values: choices.map((choice) => choiceLabel(option, choice)).join(t("or"))
		});
	}

	function describeMissing(choice: ModuleOptionChoice): string[] {
		const details = {
			docker: () => t("dockerMissing"),
			platform: () =>
				t("platformMissing", { platforms: choice.platforms?.map((name) => mainTypeLabels[name]).join(", ") ?? "" }),
			node: () => t("nodeVersionUnsupported", { versions: choice.nodeVersions?.join(t("or")) ?? "" }),
			module: () => t("moduleMissing", { modules: choice.modules?.map(getModuleTitle).join(t("or")) ?? "" }),
			logger: () =>
				t("loggerMissing", { loggers: choice.loggers?.map((name) => loggerTitles[name]).join(t("or")) ?? "" }),
			option: () => describeRequiredOption(choice)
		};
		return findMissingRequirements(choice, context).map((requirement) => details[requirement]());
	}

	return (
		<Dialog open={isOpen} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{t("title", { module: title })}</DialogTitle>
					<DialogDescription>{t("description")}</DialogDescription>
				</DialogHeader>

				<div className="space-y-6">
					{options.map((option) => {
						if (!isOptionShown(module, option, values, context)) return null;
						const listed = listChoices(module, option, values, context);
						// Choices that only wait for a module are named in one line instead of listed disabled
						const locked = listed.filter((choice) => findMissingRequirements(choice, context).includes("module"));
						const choices = listed.filter((choice) => !locked.includes(choice));
						// Nothing to decide when the other option leaves a single choice
						if (option.within && choices.length === 1) return null;
						const chosen = getOptionChoices(module, option, values, context);
						const isCompact = option.choices.every(({ icon }) => !icon);
						return (
							<fieldset key={option.name} className="space-y-2">
								<legend className="text-sm font-medium">{t(`options.${option.name}.label`)}</legend>
								<p className="text-muted-foreground text-xs leading-relaxed">
									{t(`options.${option.name}.help`)}
									{option.multiple && ` ${t(option.optional ? "optionalHint" : "multipleHint")}`}
								</p>
								<div className="grid gap-2 sm:grid-cols-2">
									{choices.map((choice) => {
										const { value, icon, flag } = choice;
										const id = `${module}-${option.name}-${value}`;
										const isChosen = chosen.includes(value);
										const missing = describeMissing(choice);
										const descriptionKey = `options.${option.name}.choices.${value.replaceAll(".", "-")}`;
										return (
											<Label
												key={value}
												htmlFor={id}
												className={`focus-within:ring-ring hover:bg-accent has-disabled:text-muted-foreground flex cursor-pointer items-center rounded-lg border transition-all focus-within:ring-2 has-disabled:cursor-not-allowed has-disabled:hover:bg-transparent ${isCompact ? "gap-2 p-2" : "gap-3 p-3"} ${
													isChosen ? "border-primary bg-primary/5" : "border-border"
												}`}>
												<input
													id={id}
													type={option.multiple ? "checkbox" : "radio"}
													name={`${module}-${option.name}`}
													className="accent-primary size-4 shrink-0"
													checked={isChosen}
													disabled={missing.length > 0}
													onChange={() => choose(option, value)}
												/>
												{icon && <ChoiceIcon icon={icon} />}
												{flag && <span aria-hidden className={`fi fi-${flag} shrink-0 rounded-sm text-xl`} />}
												<span className="min-w-0 space-y-1">
													<span className="block text-sm font-medium break-words">{choiceLabel(option, choice)}</span>
													{flag && (
														<span className="text-muted-foreground block text-xs font-normal">
															{languageNames.of(value)}
														</span>
													)}
													{t.has(descriptionKey) && (
														<span className="text-muted-foreground block text-xs font-normal">{t(descriptionKey)}</span>
													)}
													{missing.map((message) => (
														<span
															key={message}
															className="block text-xs font-normal text-amber-700 dark:text-amber-400">
															{message}
														</span>
													))}
												</span>
											</Label>
										);
									})}
								</div>
								{locked.length > 0 && (
									<p className="text-muted-foreground text-xs">
										{t("moduleUnlocks", { choices: locked.map((choice) => choiceLabel(option, choice)).join(", ") })}
									</p>
								)}
							</fieldset>
						);
					})}
				</div>

				<DialogFooter>
					<DialogClose asChild>
						<Button type="button" className="cursor-pointer">
							{t("done")}
						</Button>
					</DialogClose>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
