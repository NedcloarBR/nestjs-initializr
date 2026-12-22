import { useController, useFormContext } from "react-hook-form";
import { cn } from "@/lib/utils";
import { Icon, RadioGroup, RadioGroupItem, Tooltip, TooltipContent, TooltipTrigger } from "./ui";

interface Option {
	value: string;
	label: string;
	icon?: { name: string; subfolder: string };
	/** Why the option cannot be chosen now */
	disabledReason?: string;
}

interface Props {
	name: string;
	label: string;
	options: Option[];
	/** Explains the current choice */
	hint?: string;
}

/** Single choice field shown as a row of buttons */
export function OptionPills({ name, label, options, hint }: Props) {
	const { control } = useFormContext();
	const { field } = useController({ name, control });

	return (
		<fieldset className="space-y-2">
			<legend className="text-sm font-medium">{label}</legend>
			<RadioGroup
				aria-label={label}
				onValueChange={field.onChange}
				value={field.value}
				className="flex flex-wrap gap-2">
				{options.map(({ value, label, icon, disabledReason }) => {
					const id = `${name}-${value}`;
					return (
						<Tooltip key={value}>
							<TooltipTrigger asChild>
								<label
									htmlFor={id}
									className={cn(
										"has-focus-visible:ring-ring/50 flex min-w-12 flex-1 items-center justify-center gap-2 rounded-lg border px-2 py-2 text-sm font-medium transition-colors has-focus-visible:ring-[3px]",
										disabledReason ? "cursor-not-allowed opacity-50" : "hover:bg-accent cursor-pointer",
										field.value === value ? "border-primary bg-primary/10 text-primary" : "border-border"
									)}>
									<RadioGroupItem className="sr-only" value={value} id={id} disabled={Boolean(disabledReason)} />
									{icon && <Icon {...icon} iconType="svg" className="size-4" />}
									{label}
								</label>
							</TooltipTrigger>
							{disabledReason && <TooltipContent>{disabledReason}</TooltipContent>}
						</Tooltip>
					);
				})}
			</RadioGroup>
			{hint && (
				<p aria-live="polite" className="text-muted-foreground text-xs leading-relaxed">
					{hint}
				</p>
			)}
		</fieldset>
	);
}
