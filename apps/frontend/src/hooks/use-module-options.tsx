import { Settings2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, startTransition, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { ModuleOptionsDialog } from "@/components/module/module-options-dialog";
import { Button } from "@/components/ui";
import {
	type ChoiceContext,
	getOptionChoices,
	isOptionShown,
	type ModuleOption,
	type ModuleOptionValues,
	moduleOptions,
	type OptionsOwner
} from "@/constants/module-options";
import { useChoiceContext } from "./use-choice-context";
import { useChoiceLabel } from "./use-choice-label";

const MAX_SUMMARY_ITEMS = 4;

interface SummaryInput {
	owner: OptionsOwner;
	options: ModuleOption[];
	values: ModuleOptionValues | undefined;
	context: ChoiceContext;
	choiceLabel: ReturnType<typeof useChoiceLabel>;
}

function summarizeOptions({ owner, options, values, context, choiceLabel }: SummaryInput): string[] {
	const labels = options.flatMap((option) => {
		if (!isOptionShown(owner, option, values, context)) return [];
		const chosen = getOptionChoices(owner, option, values, context);
		return option.choices.filter(({ value }) => chosen.includes(value)).map((choice) => choiceLabel(option, choice));
	});
	const unique = [...new Set(labels)];
	const hidden = unique.length - MAX_SUMMARY_ITEMS;
	return hidden > 0 ? [...unique.slice(0, MAX_SUMMARY_ITEMS), `+${hidden}`] : unique;
}

interface CardOptions {
	/** What was chosen, to show in the card */
	summary: string[];
	/** Button that opens the dialog */
	action: ReactNode;
	dialog: ReactNode;
	open: () => void;
}

/** The options dialog of a card, the button that opens it and the summary of what was chosen */
export function useModuleOptions(owner: OptionsOwner, title: string, isSelected: boolean): CardOptions {
	const t = useTranslations("Generator.ModuleOptions");
	const { control } = useFormContext();
	const values = useWatch({ control, name: "moduleOptions" }) as ModuleOptionValues | undefined;
	const context = useChoiceContext();
	const choiceLabel = useChoiceLabel();
	const [isOpen, setIsOpen] = useState(false);
	// Every card has one: mounted on its first opening and kept, so closing still animates
	const [hasOpened, setHasOpened] = useState(false);
	const options = moduleOptions[owner];
	// A transition, so the switch that turned the module on is drawn before the dialog is built
	const open = () =>
		startTransition(() => {
			setHasOpened(true);
			setIsOpen(true);
		});
	if (!options) return { summary: [], action: null, dialog: null, open };

	return {
		summary: isSelected ? summarizeOptions({ owner, options, values, context, choiceLabel }) : [],
		action: isSelected && (
			<Button type="button" variant="ghost" size="sm" className="h-6 cursor-pointer" onClick={open}>
				<Settings2 className="size-4" />
				<span className="sr-only">{t("configure", { module: title })}</span>
			</Button>
		),
		dialog: hasOpened && (
			<ModuleOptionsDialog module={owner} title={title} options={options} isOpen={isOpen} onOpenChange={setIsOpen} />
		),
		open
	};
}
