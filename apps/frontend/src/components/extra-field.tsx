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
				"flex w-full cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50",
				isSelected ? "border-primary bg-primary/10" : "border-border"
			)}>
			<Check aria-hidden className={cn("mt-0.5 size-4 shrink-0", !isSelected && "opacity-20")} />
			<span className="min-w-0">
				<span className="block font-medium text-sm">{title}</span>
				<span className="block text-muted-foreground text-xs leading-relaxed">{description}</span>
			</span>
		</button>
	);
}
