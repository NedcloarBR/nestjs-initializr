"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** Keys a shortcut can use; the labels follow the system of the reader */
export type ShortcutKey = "mod" | "shift" | "enter" | (string & {});

const APPLE = { mod: "⌘", shift: "⇧", enter: "↵" } as const;
const OTHERS = { mod: "Ctrl", shift: "Shift", enter: "Enter" } as const;
/** Where there is no room for the names: Ctrl stays a word, the rest are the symbols printed on the keys */
const COMPACT = { mod: "Ctrl", shift: "⇧", enter: "↵" } as const;

const KEY_CLASS =
	"border-border-strong bg-background/40 inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border px-1.5 font-sans text-[11px] leading-none font-semibold";

/** Apple keyboards name the keys with symbols; known only in the browser */
function useIsApple(): boolean {
	const [isApple, setIsApple] = useState(false);
	useEffect(() => {
		setIsApple(/Mac|iPhone|iPad/.test(navigator.userAgent));
	}, []);
	return isApple;
}

/** Keys of a shortcut, as printed on the keyboard; `compact` joins them in one key */
export function Kbd({ keys, compact, className }: { keys: ShortcutKey[]; compact?: boolean; className?: string }) {
	const isApple = useIsApple();
	const labels = isApple ? APPLE : compact ? COMPACT : OTHERS;
	const label = (key: ShortcutKey) => (key in labels ? labels[key as keyof typeof labels] : key);

	if (compact) {
		return (
			<kbd aria-hidden className={cn(KEY_CLASS, "gap-1 tracking-wide", className)}>
				{keys.map(label).join(isApple ? "" : " ")}
			</kbd>
		);
	}

	return (
		<span aria-hidden className={cn("inline-flex items-center gap-1", className)}>
			{keys.map((key) => (
				<kbd key={key} className={KEY_CLASS}>
					{label(key)}
				</kbd>
			))}
		</span>
	);
}
