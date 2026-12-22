import { Check, ChevronRight, Copy, FolderTree, Rocket, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import type { ThemedToken } from "shiki/core";
import { buildFileTree, type FileNode } from "@/lib/file-tree";
import { highlight, languageOf } from "@/lib/highlight";
import { isMiddleButton, wheelScrollX } from "@/lib/tab-strip";
import { cn } from "@/lib/utils";
import { FileIcon, FolderIcon } from "./file-icon";
import { Button, Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, Spinner } from "./ui";

const OPENED_FOLDERS = new Set(["src", "src/app"]);
const FIRST_FILES = ["src/app/app.module.ts", "src/main.ts", "package.json"];
const MAX_TABS = 6;
const COPIED_FEEDBACK_MS = 1500;

const rowClass =
	"focus-visible:ring-ring/50 flex w-full cursor-pointer items-center gap-1.5 rounded-md px-2 py-[5px] text-left outline-none focus-visible:ring-2";

interface TreeProps {
	nodes: FileNode[];
	current: string;
	onSelect: (path: string) => void;
}

function FolderNode({
	name,
	path,
	children,
	current,
	onSelect
}: { name: string; path: string; children: FileNode[] } & Omit<TreeProps, "nodes">) {
	const [isOpen, setIsOpen] = useState(OPENED_FOLDERS.has(path) || current.startsWith(`${path}/`));
	// Children stay mounted after the first opening, so closing can slide them away
	const [hasOpened, setHasOpened] = useState(isOpen);
	return (
		<>
			<button
				type="button"
				aria-expanded={isOpen}
				onClick={() => {
					setHasOpened(true);
					setIsOpen(!isOpen);
				}}
				className={cn(rowClass, "hover:bg-accent text-heading")}>
				<ChevronRight
					aria-hidden
					className={cn(
						"text-muted-foreground ease-out-quint size-3.5 shrink-0 transition-transform duration-300",
						isOpen && "rotate-90"
					)}
				/>
				<FolderIcon name={name} isOpen={isOpen} />
				<span className="truncate">{name}</span>
			</button>
			<div
				inert={!isOpen}
				className={cn(
					"ease-out-quint grid transition-[grid-template-rows,opacity] duration-300",
					isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
				)}>
				<div className="ml-[13px] min-h-0 overflow-hidden border-l pl-1.5">
					{hasOpened && <FileTree nodes={children} current={current} onSelect={onSelect} />}
				</div>
			</div>
		</>
	);
}

function FileTree({ nodes, current, onSelect }: TreeProps) {
	return (
		<ul>
			{nodes.map(({ name, path, children }) => (
				<li key={path}>
					{children ? (
						<FolderNode name={name} path={path} current={current} onSelect={onSelect}>
							{children}
						</FolderNode>
					) : (
						<button
							type="button"
							aria-current={path === current}
							onClick={() => onSelect(path)}
							className={cn(
								rowClass,
								"pl-[1.625rem]",
								path === current ? "bg-active text-brand font-semibold" : "hover:bg-accent hover:text-heading"
							)}>
							<FileIcon path={path} />
							<span className="truncate">{name}</span>
						</button>
					)}
				</li>
			))}
		</ul>
	);
}

function MatchList({
	paths,
	current,
	onSelect
}: {
	paths: string[];
	current: string;
	onSelect: (path: string) => void;
}) {
	return (
		<ul>
			{paths.map((path) => {
				const parts = path.split("/");
				const name = parts.pop();
				return (
					<li key={path}>
						<button
							type="button"
							aria-current={path === current}
							onClick={() => onSelect(path)}
							className={cn(
								rowClass,
								path === current ? "bg-active text-brand font-semibold" : "hover:bg-accent hover:text-heading"
							)}>
							<FileIcon path={path} />
							<span className="truncate">{name}</span>
							<span className="text-muted-foreground ml-auto truncate pl-2 text-xs font-normal">{parts.join("/")}</span>
						</button>
					</li>
				);
			})}
		</ul>
	);
}

/** Colored lines of a file; plain lines until its grammar loads */
function useHighlightedLines(path: string, content: string): ThemedToken[][] | null {
	const [result, setResult] = useState<{ key: string; lines: ThemedToken[][] } | null>(null);
	const key = `${path}\n${content}`;

	useEffect(() => {
		const language = languageOf(path);
		if (!language) return;
		let isCurrent = true;
		highlight(content, language)
			.then((lines) => isCurrent && setResult({ key, lines }))
			.catch(() => undefined);
		return () => {
			isCurrent = false;
		};
	}, [path, content, key]);

	return result?.key === key ? result.lines : null;
}

const ITALIC = 1;
const BOLD = 2;

function CodeView({ path, content }: { path: string; content: string }) {
	const highlighted = useHighlightedLines(path, content);
	const lines = highlighted ?? content.split("\n").map((line) => [{ content: line, offset: 0 } as ThemedToken]);
	const gutter = `${String(lines.length).length + 1}ch`;

	return (
		<pre className="animate-swap min-h-0 flex-1 overflow-auto py-4 font-mono text-[13.5px] leading-[1.7] text-[var(--code-foreground)]">
			<code className="block min-w-max">
				{lines.map((tokens, index) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: lines are identified by their number
					<span key={index} className="flex pr-6 hover:bg-white/[0.03]">
						<span
							aria-hidden
							style={{ width: gutter }}
							className="mr-5 shrink-0 text-right text-white/25 tabular-nums select-none">
							{index + 1}
						</span>
						<span>
							{tokens.map((token) => (
								<span
									key={token.offset}
									style={{
										color: token.color,
										fontStyle: (token.fontStyle ?? 0) & ITALIC ? "italic" : undefined,
										fontWeight: (token.fontStyle ?? 0) & BOLD ? 700 : undefined
									}}>
									{token.content}
								</span>
							))}
							{tokens.length === 0 && " "}
						</span>
					</span>
				))}
			</code>
		</pre>
	);
}

const SKELETON_ROWS = [62, 48, 70, 40, 56, 66, 44, 52, 38, 60];

/** Shape of the explorer and the editor while the generator writes the files */
function PreviewLoading() {
	return (
		<div aria-hidden className="flex min-h-0 flex-1 flex-col md:flex-row">
			<div className="hidden shrink-0 space-y-3 border-r p-4 md:block md:w-72">
				<div className="bg-accent h-9 rounded-[10px]" />
				{SKELETON_ROWS.map((width, index) => (
					<div
						key={width}
						style={{ width: `${width}%`, marginLeft: `${(index % 3) * 12}px` }}
						className="bg-accent h-3 animate-pulse rounded"
					/>
				))}
			</div>
			<div className="bg-code flex flex-1 flex-col items-center justify-center gap-3 text-white/60">
				<Spinner className="size-6" />
			</div>
		</div>
	);
}

interface Props {
	files: Record<string, string> | null;
	/** The files are on the way; the dialog opens at once so the request shows */
	isLoading: boolean;
	onClose: () => void;
	onGenerate: () => void;
}

/** Filter and tree of the files, the left side of the preview */
function Explorer({
	paths,
	current,
	onSelect
}: {
	paths: string[];
	current: string;
	onSelect: (path: string) => void;
}) {
	const t = useTranslations("Generator.Preview");
	const tree = useMemo(() => buildFileTree(paths), [paths]);
	const [term, setTerm] = useState("");
	const search = term.trim().toLowerCase();
	const matches = search ? paths.filter((path) => path.toLowerCase().includes(search)) : [];

	return (
		<nav
			aria-label={t("files")}
			className="flex max-h-56 shrink-0 flex-col border-b md:max-h-none md:w-72 md:border-r md:border-b-0">
			<label className="relative m-3 mb-2 block">
				<span className="sr-only">{t("filter")}</span>
				<Search aria-hidden className="text-muted-foreground absolute top-1/2 left-3 size-3.5 -translate-y-1/2" />
				<input
					value={term}
					onChange={(event) => setTerm(event.target.value)}
					placeholder={t("filter")}
					className="text-heading placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/25 h-9 w-full rounded-[10px] border bg-transparent pr-3 pl-8 text-sm outline-none focus-visible:ring-[3px]"
				/>
			</label>
			<div className="min-h-0 flex-1 overflow-auto px-2 pb-3 text-[13.5px]">
				{search ? (
					matches.length > 0 ? (
						<MatchList paths={matches} current={current} onSelect={onSelect} />
					) : (
						<p className="text-muted-foreground px-2 py-6 text-center text-sm">{t("noMatch")}</p>
					)
				) : (
					<FileTree nodes={tree} current={current} onSelect={onSelect} />
				)}
			</div>
		</nav>
	);
}

/** Files of the project that would be downloaded, as the generator wrote them */
export function ProjectPreview({ files, isLoading, onClose, onGenerate }: Props) {
	const t = useTranslations("Generator.Preview");
	const paths = useMemo(() => Object.keys(files ?? {}).sort(), [files]);
	const [tabs, setTabs] = useState<string[]>([]);
	const [selected, setSelected] = useState<string | null>(null);
	const [isCopied, setIsCopied] = useState(false);

	const fallback = FIRST_FILES.find((path) => paths.includes(path)) ?? paths[0] ?? "";
	const current = selected && paths.includes(selected) ? selected : fallback;
	const openTabs = [...new Set([...tabs.filter((path) => paths.includes(path)), current])].filter(Boolean);
	const content = files?.[current] ?? "";

	useEffect(() => {
		if (files === null) {
			setTabs([]);
			setSelected(null);
		}
	}, [files]);

	function open(path: string) {
		setSelected(path);
		setTabs((previous) => {
			if (previous.includes(path)) return previous;
			const next = [...previous, path];
			return next.length > MAX_TABS ? next.slice(-MAX_TABS) : next;
		});
	}

	function closeTab(path: string) {
		const remaining = openTabs.filter((tab) => tab !== path);
		setTabs(remaining);
		if (path === current) setSelected(remaining.at(-1) ?? null);
	}

	async function copy() {
		await navigator.clipboard.writeText(content);
		setIsCopied(true);
		setTimeout(() => setIsCopied(false), COPIED_FEEDBACK_MS);
	}

	return (
		<Dialog open={files !== null || isLoading} onOpenChange={(isOpen) => !isOpen && onClose()}>
			<DialogContent showClose={false} className="flex h-[88dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
				<header className="flex items-center gap-3 border-b px-4 py-3 sm:px-5">
					<span className="bg-primary-gradient shadow-btn grid size-9 shrink-0 place-items-center rounded-[10px] text-white">
						<FolderTree aria-hidden className="size-4.5" />
					</span>
					<div className="min-w-0 flex-1">
						<DialogTitle className="text-base">{t("title")}</DialogTitle>
						<DialogDescription className="truncate text-[13px]">
							{files ? t("description", { count: paths.length }) : t("loading")}
						</DialogDescription>
					</div>
					<Button type="button" className="h-9" disabled={!files} onClick={onGenerate}>
						<Rocket aria-hidden />
						<span className="hidden sm:inline">{t("download")}</span>
					</Button>
					<DialogClose asChild>
						<Button type="button" variant="ghost" size="icon" aria-label={t("close")}>
							<X />
						</Button>
					</DialogClose>
				</header>

				{files ? (
					<div className="flex min-h-0 flex-1 flex-col md:flex-row">
						<Explorer paths={paths} current={current} onSelect={open} />

						<section aria-label={current} className="bg-code flex min-h-0 min-w-0 flex-1 flex-col">
							<div className="flex items-end border-b border-white/10 bg-black/25">
								<div ref={wheelScrollX} className="flex min-w-0 flex-1 overflow-x-auto">
									{openTabs.map((path) => (
										<div
											key={path}
											className={cn(
												"group/tab flex shrink-0 items-center border-r border-white/10 text-[13px]",
												path === current
													? "bg-code text-white shadow-[inset_0_2px_0_var(--primary)]"
													: "text-white/50 hover:text-white/80"
											)}>
											<button
												type="button"
												onClick={() => setSelected(path)}
												onMouseDown={(event) => isMiddleButton(event) && event.preventDefault()}
												onAuxClick={(event) => isMiddleButton(event) && closeTab(path)}
												className="flex cursor-pointer items-center gap-1.5 py-2.5 pr-1 pl-3.5 outline-none">
												<FileIcon path={path} />
												{path.split("/").pop()}
											</button>
											<button
												type="button"
												aria-label={`${t("close")}: ${path}`}
												onClick={() => closeTab(path)}
												className={cn(
													"mr-1.5 grid size-5 cursor-pointer place-items-center rounded hover:bg-white/10",
													path !== current && "opacity-0 group-hover/tab:opacity-100 focus-visible:opacity-100"
												)}>
												<X aria-hidden className="size-3" />
											</button>
										</div>
									))}
								</div>
							</div>
							<div className="flex items-center gap-2 border-b border-white/10 py-1.5 pr-2 pl-4">
								<ol className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden font-mono text-xs text-white/45">
									{current.split("/").map((part, index, parts) => (
										<li
											key={parts.slice(0, index + 1).join("/")}
											className="flex shrink-0 items-center gap-1 last:text-white/85">
											{index > 0 && <ChevronRight aria-hidden className="size-3 text-white/25" />}
											{part}
										</li>
									))}
								</ol>
								<Button
									type="button"
									variant="ghost"
									size="sm"
									className="h-7 text-white/60 hover:bg-white/10 hover:text-white"
									onClick={copy}>
									{isCopied ? <Check aria-hidden /> : <Copy aria-hidden />}
									{isCopied ? t("copied") : t("copy")}
								</Button>
							</div>
							<CodeView key={current} path={current} content={content} />
						</section>
					</div>
				) : (
					<PreviewLoading />
				)}
			</DialogContent>
		</Dialog>
	);
}
