import type { RefCallback } from "react";

const MIDDLE_BUTTON = 1;

/**
 * Lets the mouse wheel scroll a row sideways, both ways, with or without Shift, as the tabs of an editor.
 * Listens itself, not passively: the scroll lock of dialogs blocks one of the directions of Shift + wheel.
 */
export const wheelScrollX: RefCallback<HTMLElement> = (element) => {
	if (!element) return;

	function onWheel(event: WheelEvent) {
		if (!element || element.scrollWidth <= element.clientWidth) return;
		const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
		if (delta === 0) return;
		event.preventDefault();
		element.scrollLeft += delta;
	}

	element.addEventListener("wheel", onWheel, { passive: false });
	return () => element.removeEventListener("wheel", onWheel);
};

/** The middle button opens the autoscroll of the browser on press: tabs that close on it must stop that */
export function isMiddleButton(event: { button: number }): boolean {
	return event.button === MIDDLE_BUTTON;
}
