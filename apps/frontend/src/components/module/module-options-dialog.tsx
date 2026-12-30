import { Check, Settings2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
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
import { cn } from "@/lib/utils";
import {
	Button,
	Dialog,
	DialogClose,
	DialogCloseButton,
	DialogContent,
	DialogDescription,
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

function ChoiceGlyph({ icon, isChosen }: { icon: NonNullable<ModuleOptionChoice["icon"]>; isChosen: boolean }) {
	if ("subfolder" in icon) return <Icon {...icon} className="size-5 object-contain" />;
	const Generic = icon;
	return <Generic aria-hidden className={cn("size-[18px]", isChosen ? "text-brand" : "text-muted-foreground")} />;
}

function ChoiceIcon({ icon, isChosen }: { icon: NonNullable<ModuleOptionChoice["icon"]>; isChosen: boolean }) {
	return (
		<span
			className={cn(
				"bg-background/70 grid size-9 shrink-0 place-items-center rounded-[10px] border transition-colors",
				isChosen && "border-primary/30"
			)}>
			<ChoiceGlyph icon={icon} isChosen={isChosen} />
		</span>
	);
}

/** Box of a multiple choice, dot of a single one; the input itself stays for the keyboard and screen readers */
function ChoiceMark({ isChosen, isMultiple }: { isChosen: boolean; isMultiple: boolean }) {
	return (
		<span
			aria-hidden
			className={cn(
				"grid size-[18px] shrink-0 place-items-center border transition-colors",
				isMultiple ? "rounded-[5px]" : "rounded-full",
				isChosen ? "bg-primary-gradient border-transparent text-white" : "border-border-strong"
			)}>
			{isChosen &&
				(isMultiple ? (
					<Check className="size-3" strokeWidth={3} />
				) : (
					<span className="size-1.5 rounded-full bg-white" />
				))}
		</span>
	);
}

export function ModuleOptionsDialog({ module, title, options, isOpen, onOpenChange }: Props) {
	const t = useTranslations("Generator.ModuleOptions");
	const locale = useLocale();
	const languageNames = useMemo(() => new Intl.DisplayNames([locale], { type: "language" }), [locale]);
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
			<DialogContent showClose={false} className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
				<header className="flex items-center gap-3 border-b px-5 py-4">
					<span className="bg-primary-gradient shadow-btn grid size-9 shrink-0 place-items-center rounded-[10px] text-white">
						<Settings2 aria-hidden className="size-4.5" />
					</span>
					<div className="min-w-0 flex-1">
						<DialogTitle className="text-base">{t("title", { module: title })}</DialogTitle>
						<DialogDescription className="text-[13px]">{t("description")}</DialogDescription>
					</div>
					<DialogCloseButton />
				</header>

				<div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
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
								<legend className="text-heading text-sm font-bold">{t(`options.${option.name}.label`)}</legend>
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
												className={cn(
													"has-focus-visible:ring-ring/50 group/choice flex cursor-pointer items-center rounded-xl border font-normal transition-colors has-focus-visible:ring-[3px] has-disabled:cursor-not-allowed has-disabled:border-dashed",
													isCompact ? "gap-2.5 px-3 py-2.5" : "gap-3 p-3",
													isChosen
														? "border-primary/60 bg-card shadow-[0_10px_30px_-18px_var(--primary)]"
														: "bg-card/70 hover:border-border-strong has-disabled:hover:border-border has-disabled:bg-transparent"
												)}>
												<input
													id={id}
													type={option.multiple ? "checkbox" : "radio"}
													name={`${module}-${option.name}`}
													className="sr-only"
													checked={isChosen}
													disabled={missing.length > 0}
													onChange={() => choose(option, value)}
												/>
												{icon && <ChoiceIcon icon={icon} isChosen={isChosen} />}
												{flag && <span aria-hidden className={`fi fi-${flag} shrink-0 rounded-sm text-xl`} />}
												<span className="min-w-0 flex-1 space-y-0.5">
													<span className="text-heading group-has-disabled/choice:text-muted-foreground block text-sm font-bold break-words">
														{choiceLabel(option, choice)}
													</span>
													{flag && (
														<span className="text-muted-foreground block text-xs font-normal">
															{languageNames.of(value)}
														</span>
													)}
													{t.has(descriptionKey) && (
														<span className="block text-xs leading-relaxed font-normal">{t(descriptionKey)}</span>
													)}
													{missing.map((message) => (
														<span key={message} className="text-warning block text-xs font-medium">
															{message}
														</span>
													))}
												</span>
												<ChoiceMark isChosen={isChosen} isMultiple={option.multiple} />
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

				<footer className="flex justify-end border-t px-5 py-3">
					<DialogClose asChild>
						<Button type="button">{t("done")}</Button>
					</DialogClose>
				</footer>
			</DialogContent>
		</Dialog>
	);
}
