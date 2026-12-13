import { Check } from "lucide-react";
import { useController, useFormContext } from "react-hook-form";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui";

interface Props {
	name: string;
	title: string;
	description: string;
}

export function ExtraField({ name, title, description }: Props) {
	const { control } = useFormContext();
	const { field } = useController({
		name: "extras",
		control
	});

	const isSelected = field.value?.includes(name);

	function toggleExtra() {
		const updatedExtras = isSelected ? field.value.filter((extra: string) => extra !== name) : [...field.value, name];
		field.onChange(updatedExtras);
	}

	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					type="button"
					aria-pressed={isSelected}
					onClick={toggleExtra}
					className={cn(
						"flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 font-medium text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50",
						isSelected ? "border-primary bg-primary/10 text-primary" : "border-border"
					)}>
					{isSelected && <Check aria-hidden className="size-4" />}
					{title}
				</button>
			</TooltipTrigger>
			<TooltipContent>{description}</TooltipContent>
		</Tooltip>
	);
}
