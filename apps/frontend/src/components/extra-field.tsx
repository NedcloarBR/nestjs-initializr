import { useController, useFormContext } from "react-hook-form";
import { Label, Switch } from "./ui";

interface Props {
	name: string;
	title: string;
	description: string;
}

/** One API feature, as a row of the settings list */
export function ExtraField({ name, title, description }: Props) {
	const { control } = useFormContext();
	const { field } = useController({ name: "extras", control });
	const id = `extra-${name}`;
	const isSelected: boolean = field.value?.includes(name) ?? false;

	function toggle() {
		field.onChange(isSelected ? field.value.filter((extra: string) => extra !== name) : [...field.value, name]);
	}

	return (
		<li className="hover:bg-accent/60 relative flex items-center gap-4 px-4 py-3 transition-colors">
			<div className="min-w-0 flex-1">
				<Label htmlFor={id} className="text-heading cursor-pointer text-sm font-bold after:absolute after:inset-0">
					{title}
				</Label>
				<p className="text-[0.8125rem] leading-relaxed">{description}</p>
			</div>
			<Switch id={id} className="relative z-10" checked={isSelected} onCheckedChange={toggle} />
		</li>
	);
}
