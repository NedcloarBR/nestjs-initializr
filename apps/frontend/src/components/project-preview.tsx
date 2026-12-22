import { Check, Copy, FileText, Folder, Rocket } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { buildFileTree, type FileNode } from "@/lib/file-tree";
import { cn } from "@/lib/utils";
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui";

const OPENED_FOLDERS = ["src"];
const COPIED_FEEDBACK_MS = 1500;

interface TreeProps {
	nodes: FileNode[];
	current: string;
	onSelect: (path: string) => void;
}

function FileTree({ nodes, current, onSelect }: TreeProps) {
	return (
		<ul className="space-y-0.5">
			{nodes.map(({ name, path, children }) => (
				<li key={path}>
					{children ? (
						<details open={OPENED_FOLDERS.includes(path)}>
							<summary className="hover:bg-accent flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-1">
								<Folder aria-hidden className="text-muted-foreground size-3.5 shrink-0" />
								{name}
							</summary>
							<div className="border-border ml-3 border-l pl-1.5">
								<FileTree nodes={children} current={current} onSelect={onSelect} />
							</div>
						</details>
					) : (
						<button
							type="button"
							aria-current={path === current}
							onClick={() => onSelect(path)}
							className={cn(
								"hover:bg-accent flex w-full cursor-pointer items-center gap-1.5 rounded px-1.5 py-1 text-left",
								path === current && "bg-primary/10 font-medium"
							)}>
							<FileText aria-hidden className="text-muted-foreground size-3.5 shrink-0" />
							<span className="truncate">{name}</span>
						</button>
					)}
				</li>
			))}
		</ul>
	);
}

interface Props {
	files: Record<string, string> | null;
	onClose: () => void;
	onGenerate: () => void;
}

/** Files of the project that would be downloaded, as the generator wrote them */
export function ProjectPreview({ files, onClose, onGenerate }: Props) {
	const t = useTranslations("Generator.Preview");
	const [selected, setSelected] = useState<string | null>(null);
	const [isCopied, setIsCopied] = useState(false);
	const paths = useMemo(() => Object.keys(files ?? {}), [files]);
	const tree = useMemo(() => buildFileTree(paths), [paths]);
	const fallback = ["src/app.module.ts", "package.json"].find((path) => paths.includes(path)) ?? paths[0] ?? "";
	const current = selected && paths.includes(selected) ? selected : fallback;
	const content = files?.[current] ?? "";

	async function copy() {
		await navigator.clipboard.writeText(content);
		setIsCopied(true);
		setTimeout(() => setIsCopied(false), COPIED_FEEDBACK_MS);
	}

	return (
		<Dialog open={files !== null} onOpenChange={(isOpen) => !isOpen && onClose()}>
			<DialogContent className="flex h-[85dvh] flex-col gap-3 sm:max-w-5xl">
				<DialogHeader>
					<DialogTitle>{t("title")}</DialogTitle>
					<DialogDescription>{t("description", { count: paths.length })}</DialogDescription>
				</DialogHeader>

				<div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row">
					<nav
						aria-label={t("files")}
						className="border-border max-h-48 shrink-0 overflow-auto rounded-lg border p-2 text-sm md:max-h-none md:w-64">
						<FileTree nodes={tree} current={current} onSelect={setSelected} />
					</nav>
					<div className="border-border flex min-h-0 min-w-0 flex-1 flex-col rounded-lg border">
						<div className="border-border flex items-center justify-between gap-2 border-b px-3 py-1.5">
							<span className="truncate font-mono text-xs">{current}</span>
							<Button type="button" variant="ghost" size="sm" className="cursor-pointer" onClick={copy}>
								{isCopied ? <Check aria-hidden /> : <Copy aria-hidden />}
								<span className="sr-only">{t("copy")}</span>
							</Button>
						</div>
						<pre className="min-h-0 flex-1 overflow-auto p-3 font-mono text-xs leading-relaxed">{content}</pre>
					</div>
				</div>

				<Button type="button" className="cursor-pointer self-end" onClick={onGenerate}>
					<Rocket aria-hidden />
					{t("download")}
				</Button>
			</DialogContent>
		</Dialog>
	);
}
