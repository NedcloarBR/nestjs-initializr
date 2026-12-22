import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Icon, Label, Switch } from "../ui";

interface Props {
	id: string;
	title: string;
	description: string;
	icon: { name: string; iconType: "svg" | "png"; subfolder?: string };
	isSelected: boolean;
	/** Why the card cannot be turned on now */
	disabledReasons?: string[];
	onToggle: () => void;
	/** Button next to the switch */
	action?: ReactNode;
	/** Summary of the choices made inside the card */
	summary?: string[];
}

/** The whole card toggles the switch; `action` stays above that click area */
export function SelectableCard({
	id,
	title,
	description,
	icon,
	isSelected,
	disabledReasons = [],
	onToggle,
	action,
	summary = []
}: Props) {
	const isDisabled = disabledReasons.length > 0 && !isSelected;

	return (
		<div
			data-slot="card"
			className={cn(
				"bg-card relative flex gap-3 rounded-xl border p-3 transition-colors",
				isSelected ? "border-primary bg-primary/5" : "border-border",
				!isDisabled && "hover:border-primary/60"
			)}>
			<div className={cn("bg-primary/10 h-fit rounded-lg p-1.5", isDisabled && "opacity-50")}>
				<Icon {...icon} className="size-6" />
			</div>

			<div className="min-w-0 flex-1 space-y-1">
				<div className="flex min-h-6 items-center justify-between gap-2">
					<Label
						htmlFor={id}
						className={cn(
							"min-w-0 leading-tight font-semibold after:absolute after:inset-0 after:rounded-xl",
							isDisabled ? "text-muted-foreground cursor-not-allowed" : "cursor-pointer"
						)}>
						<span className="break-words">{title}</span>
					</Label>
					<div className="flex shrink-0 items-center gap-1">
						{action && <div className="relative z-10">{action}</div>}
						<Switch
							id={id}
							className="relative z-10 cursor-pointer"
							checked={isSelected}
							disabled={isDisabled}
							onCheckedChange={onToggle}
						/>
					</div>
				</div>

				<p className="text-muted-foreground text-xs leading-relaxed">{description}</p>

				{summary.length > 0 && (
					<ul className="flex flex-wrap gap-1 pt-1">
						{summary.map((item) => (
							<li key={item} className="bg-primary/10 rounded-md px-1.5 py-0.5 text-xs font-medium">
								{item}
							</li>
						))}
					</ul>
				)}

				{isDisabled &&
					disabledReasons.map((reason) => (
						<p key={reason} className="text-xs text-amber-700 dark:text-amber-400">
							{reason}
						</p>
					))}
			</div>
		</div>
	);
}
