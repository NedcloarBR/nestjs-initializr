import { useLocale, useTranslations } from "next-intl";
import { useController, useFormContext } from "react-hook-form";
import {
	findMissingRequirements,
	getOptionChoices,
	listChoices,
	type ModuleOption,
	type ModuleOptionChoice,
	type ModuleOptionValues
} from "@/constants/module-options";
import type { ModuleName } from "@/constants/modules";
import { mainTypeLabels } from "@/constants/nest-versions";
import { useChoiceContext } from "@/hooks/use-choice-context";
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
	module: ModuleName;
	title: string;
	options: ModuleOption[];
	isOpen: boolean;
	onOpenChange: (isOpen: boolean) => void;
}

function ChoiceIcon({ icon }: { icon: NonNullable<ModuleOptionChoice["icon"]> }) {
	if ("subfolder" in icon) return <Icon {...icon} className="size-8 shrink-0 object-contain" />;
	const Generic = icon;
	return <Generic aria-hidden className="size-8 shrink-0 p-1 text-muted-foreground" />;
}

export function ModuleOptionsDialog({ module, title, options, isOpen, onOpenChange }: Props) {
	const t = useTranslations("Generator.ModuleOptions");
	const languageNames = new Intl.DisplayNames([useLocale()], { type: "language" });
	const { control } = useFormContext();
	const { field } = useController({ name: "moduleOptions", control });
	const context = useChoiceContext();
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

	function describeMissing(choice: ModuleOptionChoice): string[] {
		const details = {
			docker: () => t("dockerMissing"),
			platform: () =>
				t("platformMissing", { platforms: choice.platforms?.map((name) => mainTypeLabels[name]).join(", ") ?? "" }),
			nodeVersion: () => t("nodeVersionMissing", { versions: choice.nodeVersions?.join(", ") ?? "" })
		};
		return findMissingRequirements(choice, context).map((requirement) => details[requirement]());
	}

	return (
		<Dialog open={isOpen} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{t("title", { module: title })}</DialogTitle>
					<DialogDescription>{t("description")}</DialogDescription>
				</DialogHeader>

				{options.map((option) => {
					const choices = listChoices(module, option, values, context);
					// Nothing to decide when the other option leaves a single choice
					if (option.within && choices.length === 1) return null;
					const chosen = getOptionChoices(module, option, values, context);
					const isCompact = option.choices.every(({ icon }) => !icon);
					return (
						<fieldset key={option.name} className="space-y-2">
							<legend className="font-medium text-sm">{t(`options.${option.name}.label`)}</legend>
							<p className="text-muted-foreground text-xs leading-relaxed">
								{t(`options.${option.name}.help`)}
								{option.multiple && ` ${t(option.optional ? "optionalHint" : "multipleHint")}`}
							</p>
							<div className={isCompact ? "grid gap-2 sm:grid-cols-2" : "space-y-2"}>
								{choices.map((choice) => {
									const { value, label, icon, flag } = choice;
									const id = `${module}-${option.name}-${value}`;
									const isChosen = chosen.includes(value);
									const missing = describeMissing(choice);
									const descriptionKey = `options.${option.name}.choices.${value.replaceAll(".", "-")}`;
									return (
										<Label
											key={value}
											htmlFor={id}
											className={`flex cursor-pointer items-center rounded-lg border transition-all focus-within:ring-2 focus-within:ring-ring hover:bg-accent has-disabled:cursor-not-allowed has-disabled:text-muted-foreground has-disabled:hover:bg-transparent ${isCompact ? "gap-2 p-2" : "gap-3 p-3"} ${
												isChosen ? "border-primary bg-primary/5" : "border-border"
											}`}>
											<input
												id={id}
												type={option.multiple ? "checkbox" : "radio"}
												name={`${module}-${option.name}`}
												className="size-4 shrink-0 accent-primary"
												checked={isChosen}
												disabled={missing.length > 0}
												onChange={() => choose(option, value)}
											/>
											{icon && <ChoiceIcon icon={icon} />}
											{flag && <span aria-hidden className={`fi fi-${flag} shrink-0 rounded-sm text-xl`} />}
											<span className="min-w-0 space-y-1">
												<span className="block break-words font-medium text-sm">{label}</span>
												{flag && (
													<span className="block font-normal text-muted-foreground text-xs">
														{languageNames.of(value)}
													</span>
												)}
												{t.has(descriptionKey) && (
													<span className="block font-normal text-muted-foreground text-xs">{t(descriptionKey)}</span>
												)}
												{missing.map((message) => (
													<span key={message} className="block font-normal text-amber-700 text-xs dark:text-amber-400">
														{message}
													</span>
												))}
											</span>
										</Label>
									);
								})}
							</div>
						</fieldset>
					);
				})}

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
