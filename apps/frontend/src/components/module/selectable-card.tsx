import { type ReactNode, useEffect, useRef, useState } from "react";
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

/** True for a moment after the card is turned on by the reader, not when it renders already on */
function useJustSelected(isSelected: boolean): boolean {
	const was = useRef(isSelected);
	const [isJust, setIsJust] = useState(false);
	useEffect(() => {
		if (isSelected && !was.current) setIsJust(true);
		if (!isSelected) setIsJust(false);
		was.current = isSelected;
	}, [isSelected]);
	return isJust;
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
	const isJustSelected = useJustSelected(isSelected);

	return (
		<div
			data-slot="card"
			data-card={id}
			data-selected={isSelected}
			className={cn(
				"data-[highlight=true]:ring-ring ease-out-quint relative flex scroll-mt-28 gap-3.5 rounded-xl border p-4 transition-[border-color,background-color,box-shadow] duration-300 data-[highlight=true]:ring-2",
				"before:via-primary before:pointer-events-none before:absolute before:inset-x-8 before:-top-px before:h-px before:bg-gradient-to-r before:from-transparent before:to-transparent before:opacity-0 before:transition-opacity before:duration-500",
				isSelected && "before:opacity-100",
				isSelected ? "border-primary/60 bg-card shadow-[0_10px_30px_-18px_var(--primary)]" : "bg-card/70",
				!(isDisabled || isSelected) && "hover:border-border-strong",
				isDisabled && "bg-transparent"
			)}>
			<span
				className={cn(
					"bg-background/70 grid size-10 shrink-0 place-items-center rounded-[10px] border transition-colors duration-300",
					isSelected && "border-primary/30",
					isJustSelected && "animate-pop"
				)}>
				<Icon {...icon} className={cn("size-6 object-contain", isDisabled && "opacity-35 grayscale")} />
			</span>

			<div className="min-w-0 flex-1 space-y-1.5">
				<div className="flex min-h-10 items-center justify-between gap-2">
					<Label
						htmlFor={id}
						className={cn(
							"min-w-0 text-[0.9375rem] leading-tight font-bold after:absolute after:inset-0 after:rounded-xl",
							isDisabled ? "text-muted-foreground cursor-not-allowed" : "cursor-pointer",
							!isDisabled && "text-heading"
						)}>
						<span className="break-words">{title}</span>
					</Label>
					<div className="flex shrink-0 items-center gap-1">
						{action && <div className="relative z-10">{action}</div>}
						<Switch
							id={id}
							className="relative z-10"
							checked={isSelected}
							disabled={isDisabled}
							onCheckedChange={onToggle}
						/>
					</div>
				</div>

				<p className="text-[0.8125rem] leading-relaxed">{description}</p>

				{summary.length > 0 && (
					<ul className="flex flex-wrap gap-1 pt-0.5">
						{summary.map((item) => (
							<li
								key={item}
								className="bg-accent text-heading animate-swap rounded-md px-1.5 py-0.5 text-xs font-semibold">
								{item}
							</li>
						))}
					</ul>
				)}

				{isDisabled &&
					disabledReasons.map((reason) => (
						<p key={reason} className="text-warning text-xs leading-snug font-medium">
							{reason}
						</p>
					))}
			</div>
		</div>
	);
}
