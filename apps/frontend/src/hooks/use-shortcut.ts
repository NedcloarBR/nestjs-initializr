import { useEffect, useRef } from "react";

interface Shortcut {
	key: string;
	shift?: boolean;
	run: () => void;
}

/** Ctrl (⌘ on Apple) plus a key, anywhere on the page */
export function useShortcuts(shortcuts: Shortcut[]) {
	const latest = useRef(shortcuts);
	latest.current = shortcuts;

	useEffect(() => {
		function onKeyDown(event: KeyboardEvent) {
			if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
			const match = latest.current.find(
				({ key, shift = false }) => event.key.toLowerCase() === key.toLowerCase() && event.shiftKey === shift
			);
			if (!match) return;
			event.preventDefault();
			match.run();
		}
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);
}
