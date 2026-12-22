import { Check, Download, ExternalLink, PackagePlus, Plus, Search, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useController, useFormContext } from "react-hook-form";
import { SiNpm } from "react-icons/si";
import { Button, Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { NPMPackage, SimpleNPMPackage } from "@/types/npm";

const SEARCH_DELAY_MS = 300;
const SKELETON_ROWS = ["a", "b", "c", "d", "e"];

/** Some packages publish their README banner as the description */
function plainText(description: string | undefined): string {
	return (description ?? "")
		.replace(/<[^>]*>/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

interface Props {
	packages: NPMPackage[];
	loading: boolean;
	isOpen: boolean;
	onOpenChange: (isOpen: boolean) => void;
	fetchPackages: (packageName?: string) => void;
}

/** Production or development, chosen before adding and changeable after */
function DependencyKind({
	name,
	isDev,
	onChange
}: {
	name: string;
	isDev: boolean;
	onChange: (isDev: boolean) => void;
}) {
	const t = useTranslations("Generator.ExtraPackages");
	return (
		<fieldset className="bg-background/60 flex rounded-lg border p-0.5">
			<legend className="sr-only">{t("kind", { name })}</legend>
			{[false, true].map((dev) => (
				<label
					key={String(dev)}
					className={cn(
						"has-focus-visible:ring-ring/50 cursor-pointer rounded-md px-2 py-1 text-xs font-semibold transition-colors has-focus-visible:ring-2",
						dev === isDev ? "bg-accent text-heading" : "text-muted-foreground hover:text-heading"
					)}>
					<input
						type="radio"
						name={`kind-${name}`}
						className="sr-only"
						checked={dev === isDev}
						onChange={() => onChange(dev)}
					/>
					{dev ? t("Dependency.devShort") : t("Dependency.prodShort")}
				</label>
			))}
		</fieldset>
	);
}

interface RowProps {
	pkg: NPMPackage;
	added: SimpleNPMPackage | undefined;
	onAdd: (isDev: boolean) => void;
	onRemove: () => void;
	onKindChange: (isDev: boolean) => void;
}

function PackageRow({ pkg, added, onAdd, onRemove, onKindChange }: RowProps) {
	const t = useTranslations("Generator.ExtraPackages");
	const numbers = new Intl.NumberFormat(useLocale(), { notation: "compact" });
	const [isDev, setIsDev] = useState(added?.dev ?? false);
	const { name, version, links, publisher } = pkg.package;
	const description = plainText(pkg.package.description);

	function changeKind(dev: boolean) {
		setIsDev(dev);
		if (added) onKindChange(dev);
	}

	return (
		<li
			className={cn(
				"flex items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors",
				added ? "border-primary/60 bg-card shadow-[0_10px_30px_-18px_var(--primary)]" : "bg-card/70"
			)}>
			<span className="bg-background/70 grid size-9 shrink-0 place-items-center rounded-[10px] border">
				<SiNpm aria-hidden className="size-4 text-[#cb3837]" />
			</span>
			<div className="min-w-0 flex-1 space-y-1">
				<div className="flex flex-wrap items-baseline gap-x-2">
					<span className="text-heading truncate font-mono text-sm font-semibold">{name}</span>
					<span className="text-muted-foreground font-mono text-xs">{version}</span>
				</div>
				{description && <p className="line-clamp-2 text-[13px] leading-snug">{description}</p>}
				<p className="text-muted-foreground flex flex-wrap items-center gap-x-3 text-xs">
					<span className="flex items-center gap-1">
						<Download aria-hidden className="size-3" />
						{t("weekly", { count: numbers.format(pkg.downloads.weekly) })}
					</span>
					{publisher?.username && <span>{publisher.username}</span>}
					{links.npm && (
						<a
							href={links.npm}
							target="_blank"
							rel="noopener noreferrer"
							className="hover:text-heading flex items-center gap-1 underline-offset-2 hover:underline">
							<ExternalLink aria-hidden className="size-3" />
							{t("viewOnNPM")}
						</a>
					)}
				</p>
			</div>
			<div className="flex shrink-0 flex-col items-end gap-2">
				<DependencyKind name={name} isDev={isDev} onChange={changeKind} />
				{added ? (
					<Button type="button" variant="outline" size="sm" className="group/added h-8" onClick={onRemove}>
						<Check aria-hidden className="text-success group-hover/added:hidden" />
						<X aria-hidden className="hidden group-hover/added:block" />
						<span className="group-hover/added:hidden">{t("added")}</span>
						<span className="hidden group-hover/added:inline">{t("remove")}</span>
					</Button>
				) : (
					<Button type="button" size="sm" className="h-8" onClick={() => onAdd(isDev)}>
						<Plus aria-hidden />
						{t("add")}
					</Button>
				)}
			</div>
		</li>
	);
}

function LoadingRows() {
	return (
		<ul aria-hidden className="space-y-2">
			{SKELETON_ROWS.map((row) => (
				<li key={row} className="flex animate-pulse gap-3 rounded-xl border px-3.5 py-3">
					<span className="bg-accent size-9 rounded-[10px]" />
					<span className="flex-1 space-y-2 py-1">
						<span className="bg-accent block h-3 w-1/3 rounded" />
						<span className="bg-accent block h-3 w-2/3 rounded" />
					</span>
				</li>
			))}
		</ul>
	);
}

/** Search on npm for packages that are not modules of the generator */
export function ExtraPackageModal({ packages, isOpen, onOpenChange, fetchPackages, loading }: Props) {
	const t = useTranslations("Generator.ExtraPackages");
	const [term, setTerm] = useState("");
	const { control } = useFormContext();
	const { field } = useController({ name: "extraPackages", control });
	const selected = (field.value ?? []) as SimpleNPMPackage[];

	useEffect(() => {
		const timer = setTimeout(() => fetchPackages(term.trim() || undefined), SEARCH_DELAY_MS);
		return () => clearTimeout(timer);
	}, [term, fetchPackages]);

	function add({ package: pkg }: NPMPackage, dev: boolean) {
		const { name, version, links } = pkg;
		const description = plainText(pkg.description);
		field.onChange([...selected, { name, version, description, links: { npm: links.npm }, dev }]);
	}

	const remove = (name: string) => field.onChange(selected.filter((pkg) => pkg.name !== name));
	const setKind = (name: string, dev: boolean) =>
		field.onChange(selected.map((pkg) => (pkg.name === name ? { ...pkg, dev } : pkg)));

	return (
		<Dialog open={isOpen} onOpenChange={onOpenChange}>
			<DialogContent
				showClose={false}
				className="flex h-[min(44rem,85dvh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
				<header className="flex items-center gap-3 px-5 pt-4 pb-3">
					<span className="bg-primary-gradient shadow-btn grid size-9 shrink-0 place-items-center rounded-[10px] text-white">
						<PackagePlus aria-hidden className="size-4.5" />
					</span>
					<div className="min-w-0 flex-1">
						<DialogTitle className="text-base">{t("title")}</DialogTitle>
						<DialogDescription className="text-[13px]">{t("searchDescription")}</DialogDescription>
					</div>
					<DialogClose asChild>
						<Button type="button" variant="ghost" size="icon" aria-label={t("close")}>
							<X />
						</Button>
					</DialogClose>
				</header>

				<div className="flex items-center gap-3 border-y px-5">
					<Search aria-hidden className="text-muted-foreground size-4 shrink-0" />
					<input
						value={term}
						onChange={(event) => setTerm(event.target.value)}
						placeholder={t("search")}
						aria-label={t("search")}
						className="text-heading placeholder:text-muted-foreground h-12 flex-1 bg-transparent text-[15px] outline-none"
					/>
					{selected.length > 0 && (
						<span className="text-brand shrink-0 text-xs font-semibold">
							{t("addedCount", { count: selected.length })}
						</span>
					)}
				</div>

				<div className="min-h-0 flex-1 overflow-y-auto p-3">
					{loading ? (
						<LoadingRows />
					) : packages.length === 0 ? (
						<p className="text-muted-foreground py-12 text-center text-sm">{t("noResults")}</p>
					) : (
						<ul className="space-y-2">
							{packages.map((pkg) => (
								<PackageRow
									key={pkg.package.name}
									pkg={pkg}
									added={selected.find(({ name }) => name === pkg.package.name)}
									onAdd={(dev) => add(pkg, dev)}
									onRemove={() => remove(pkg.package.name)}
									onKindChange={(dev) => setKind(pkg.package.name, dev)}
								/>
							))}
						</ul>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
