import { Check } from "lucide-react";
import { useController, useFormContext } from "react-hook-form";
import { cn } from "@/lib/utils";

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
		<button
			type="button"
			aria-pressed={isSelected}
			onClick={toggleExtra}
			className={cn(
				"hover:bg-accent focus-visible:ring-ring/50 flex w-full cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-left transition-colors outline-none focus-visible:ring-[3px]",
				isSelected ? "border-primary bg-primary/10" : "border-border"
			)}>
			<Check aria-hidden className={cn("mt-0.5 size-4 shrink-0", !isSelected && "opacity-20")} />
			<span className="min-w-0">
				<span className="block text-sm font-medium">{title}</span>
				<span className="text-muted-foreground block text-xs leading-relaxed">{description}</span>
			</span>
		</button>
	);
}
