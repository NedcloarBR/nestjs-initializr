"use client";

import { useTranslations } from "next-intl";
import {
	type CSSProperties,
	type ReactNode,
	type RefObject,
	useEffect,
	useLayoutEffect,
	useRef,
	useState
} from "react";
import { cn } from "@/lib/utils";
import { categorySectionId, MODULE_CATEGORIES, PROJECT_CATEGORIES } from "./module/module-list";
import { Kbd, type ShortcutKey } from "./ui/kbd";

export const PROJECT_SECTION_ID = "project";

/** Distance from the top of the viewport where a section counts as the one being read, below the header */
const READING_LINE = 140;
const MANUAL_SCROLL_EVENTS = ["wheel", "touchmove", "keydown"] as const;

/**
 * The section being read. A clicked link stays current until the reader scrolls by hand,
 * since the last sections never reach the top of the page.
 */
function useCurrentSection(): [string, (id: string) => void] {
	const [current, setCurrent] = useState(PROJECT_SECTION_ID);
	const clicked = useRef<string | null>(null);

	useEffect(() => {
		let frame = 0;
		function update() {
			frame = 0;
			if (clicked.current) return;
			const sections = [...document.querySelectorAll<HTMLElement>("[data-nav-section]")];
			const isAtBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
			const passed = sections.filter((section) => section.getBoundingClientRect().top <= READING_LINE);
			const section = isAtBottom ? sections.at(-1) : (passed.at(-1) ?? sections[0]);
			if (section) setCurrent(section.id);
		}
		const onScroll = () => {
			frame ||= requestAnimationFrame(update);
		};
		const release = () => {
			clicked.current = null;
		};

		update();
		window.addEventListener("scroll", onScroll, { passive: true });
		for (const event of MANUAL_SCROLL_EVENTS) window.addEventListener(event, release, { passive: true });
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("scroll", onScroll);
			for (const event of MANUAL_SCROLL_EVENTS) window.removeEventListener(event, release);
		};
	}, []);

	function select(id: string) {
		clicked.current = id;
		setCurrent(id);
	}

	return [current, select];
}

interface LinkProps {
	id: string;
	current: string;
	onSelect: (id: string) => void;
	children: ReactNode;
}

function NavLink({ id, current, onSelect, children }: LinkProps) {
	const isCurrent = id === current;
	return (
		<a
			href={`#${id}`}
			onClick={() => onSelect(id)}
			aria-current={isCurrent ? "location" : undefined}
			className={cn(
				"focus-visible:ring-ring/50 relative block rounded-lg px-3 py-1.5 text-[14.5px] transition-colors duration-300 outline-none focus-visible:ring-[3px]",
				isCurrent ? "text-brand font-semibold" : "hover:bg-accent hover:text-heading"
			)}>
			{children}
		</a>
	);
}

function NavGroup({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="space-y-2">
			<p className="text-heading px-3 text-[13px] font-bold tracking-[0.07em] uppercase">{label}</p>
			<ul className="space-y-0.5 pl-2">{children}</ul>
		</div>
	);
}

/** Box of the current link, so one highlight can slide between links instead of jumping */
function useIndicator(list: RefObject<HTMLElement | null>, current: string): CSSProperties {
	const [box, setBox] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
	const hasMoved = useRef(false);

	useLayoutEffect(() => {
		function measure() {
			const link = list.current?.querySelector<HTMLElement>(`a[href="#${current}"]`);
			if (link)
				setBox({ top: link.offsetTop, left: link.offsetLeft, width: link.offsetWidth, height: link.offsetHeight });
		}
		measure();
		window.addEventListener("resize", measure);
		return () => window.removeEventListener("resize", measure);
	}, [list, current]);

	useEffect(() => {
		if (box) hasMoved.current = true;
	}, [box]);

	if (!box) return { opacity: 0 };
	return {
		translate: `${box.left}px ${box.top}px`,
		width: box.width,
		height: box.height,
		transitionDuration: hasMoved.current ? undefined : "0s"
	};
}

const SHORTCUTS: { label: "search" | "generate" | "preview"; keys: ShortcutKey[] }[] = [
	{ label: "search", keys: ["mod", "K"] },
	{ label: "generate", keys: ["mod", "enter"] },
	{ label: "preview", keys: ["mod", "shift", "enter"] }
];

function Shortcuts() {
	const t = useTranslations("Generator.Nav.shortcuts");
	return (
		<div className="mx-4 mt-4 space-y-2 border-t px-3 pt-4">
			<p className="text-muted-foreground text-[12px] font-bold tracking-[0.07em] uppercase">{t("title")}</p>
			<dl className="space-y-1.5 text-[13px]">
				{SHORTCUTS.map(({ label, keys }) => (
					<div key={label} className="flex items-center justify-between gap-2">
						<dt>{t(label)}</dt>
						<dd>
							<Kbd keys={keys} compact={keys.length > 2} />
						</dd>
					</div>
				))}
			</dl>
		</div>
	);
}

/** Contents of the page, like the sidebar of a documentation site */
export function GeneratorNav({ footer }: { footer: ReactNode }) {
	const t = useTranslations("Generator");
	const [current, select] = useCurrentSection();
	const list = useRef<HTMLDivElement>(null);
	const indicator = useIndicator(list, current);
	const link = (id: string, label: string) => (
		<li key={id}>
			<NavLink id={id} current={current} onSelect={select}>
				{label}
			</NavLink>
		</li>
	);

	return (
		<nav
			aria-label={t("Nav.label")}
			className="panel enter-1 sticky top-[5.5rem] hidden max-h-[calc(100dvh-6.5rem)] flex-col self-start py-5 lg:flex">
			<div ref={list} className="relative min-h-0 flex-1 space-y-6 overflow-y-auto px-4">
				<span
					aria-hidden
					style={indicator}
					className="bg-active before:bg-primary-gradient ease-out-quint absolute top-0 left-0 rounded-lg transition-[translate,width,height] duration-500 before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full"
				/>
				<NavGroup label={t("Nav.project")}>
					{link(PROJECT_SECTION_ID, t("Nav.basics"))}
					{PROJECT_CATEGORIES.map((category) => link(categorySectionId(category), t(`Filter.categories.${category}`)))}
				</NavGroup>
				<NavGroup label={t("Nav.modules")}>
					{MODULE_CATEGORIES.map((category) => link(categorySectionId(category), t(`Filter.categories.${category}`)))}
				</NavGroup>
			</div>
			<Shortcuts />
			<div className="mx-4 mt-4 flex items-center gap-1 border-t pt-4">{footer}</div>
		</nav>
	);
}
