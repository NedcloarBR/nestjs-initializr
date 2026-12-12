import { useTranslations } from "next-intl";
import { useController, useFormContext, useWatch } from "react-hook-form";
import {
	getOptionChoices,
	type ModuleOption,
	type ModuleOptionChoice,
	type ModuleOptionValues
} from "@/constants/module-options";
import type { ModuleName } from "@/constants/modules";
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

function ChoiceIcon({ icon }: { icon: ModuleOptionChoice["icon"] }) {
	if ("subfolder" in icon) return <Icon {...icon} className="size-8 shrink-0 object-contain" />;
	const Generic = icon;
	return <Generic aria-hidden className="size-8 shrink-0 p-1 text-muted-foreground" />;
}

export function ModuleOptionsDialog({ module, title, options, isOpen, onOpenChange }: Props) {
	const t = useTranslations("Generator.ModuleOptions");
	const { control } = useFormContext();
	const { field } = useController({ name: "moduleOptions", control });
	const hasDocker = useWatch({ control, name: "docker" });
	const values: ModuleOptionValues = field.value ?? {};

	function choose(option: ModuleOption, value: string) {
		const current = getOptionChoices(module, option, values);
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

	return (
		<Dialog open={isOpen} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{t("title", { module: title })}</DialogTitle>
					<DialogDescription>{t("description")}</DialogDescription>
				</DialogHeader>

				{options.map((option) => {
					const chosen = getOptionChoices(module, option, values);
					return (
						<fieldset key={option.name} className="space-y-2">
							<legend className="font-medium text-sm">{t(`options.${option.name}.label`)}</legend>
							{option.multiple && (
								<p className="text-muted-foreground text-xs">{t(option.optional ? "optionalHint" : "multipleHint")}</p>
							)}
							{option.choices.map(({ value, label, icon, requiresDocker }) => {
								const id = `${module}-${option.name}-${value}`;
								const isChosen = chosen.includes(value);
								const missesDocker = Boolean(requiresDocker) && !hasDocker;
								const descriptionKey = `options.${option.name}.choices.${value.replaceAll(".", "-")}`;
								return (
									<Label
										key={value}
										htmlFor={id}
										className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-all focus-within:ring-2 focus-within:ring-ring hover:bg-accent has-disabled:cursor-not-allowed has-disabled:opacity-60 ${
											isChosen ? "border-primary bg-primary/5" : "border-border"
										}`}>
										<input
											id={id}
											type={option.multiple ? "checkbox" : "radio"}
											name={`${module}-${option.name}`}
											className="size-4 shrink-0 accent-primary"
											checked={isChosen}
											disabled={missesDocker && !isChosen}
											onChange={() => choose(option, value)}
										/>
										<ChoiceIcon icon={icon} />
										<span className="space-y-1">
											<span className="block font-medium text-sm">{label}</span>
											{t.has(descriptionKey) && (
												<span className="block font-normal text-muted-foreground text-xs">{t(descriptionKey)}</span>
											)}
											{missesDocker && (
												<span className="block font-normal text-destructive text-xs">{t("dockerMissing")}</span>
											)}
										</span>
									</Label>
								);
							})}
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
