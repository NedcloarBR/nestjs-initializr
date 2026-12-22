import { ChevronDown, PackagePlus, Plus, ShieldAlert, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useRef, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { hasAvailableChoices } from "@/constants/module-options";
import {
	getModuleIconType,
	getModuleTitle,
	linterFormatterRequiredModules,
	type ModuleName
} from "@/constants/modules";
import { type CompatibilitySelection, isModuleSupported, mainTypeLabels } from "@/constants/nest-versions";
import { useChoiceContext } from "@/hooks/use-choice-context";
import { useModuleOptions } from "@/hooks/use-module-options";
import { useVulnerabilities } from "@/hooks/use-vulnerabilities";
import { cn } from "@/lib/utils";
import { highestSeverity } from "@/lib/vulnerabilities";
import type { GeneratorFormInputType } from "@/types/form";
import { ModuleCategory } from "@/types/module";
import type { SimpleNPMPackage } from "@/types/npm";
import { Button, Icon, Tooltip, TooltipContent, TooltipTrigger } from "./ui";

interface Props {
	/** Shows the category of a choice in the module list */
	onShowCategory: (category: ModuleCategory) => void;
	onAddPackage: () => void;
	/** Stays at the bottom, in view however long the lists are */
	footer: ReactNode;
}

/** Modules listed before "show all" */

function Section({
	title,
	count,
	action,
	className,
	children
}: {
	title: string;
	count?: number;
	action?: ReactNode;
	className?: string;
	children: ReactNode;
}) {
	return (
		<section className={cn("space-y-1.5", className)}>
			<div className="flex min-h-8 items-center justify-between gap-2">
				<h3 className="text-[13px] font-bold">
					{title}
					{count !== undefined && (
						<span
							key={count}
							className="text-muted-foreground animate-swap ml-1.5 inline-block font-medium tabular-nums">
							{count}
						</span>
					)}
				</h3>
				{action}
			</div>
			{children}
		</section>
	);
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
	return (
		<Button
			type="button"
			variant="ghost"
			size="icon"
			className="text-muted-foreground size-7 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
			aria-label={label}
			onClick={onClick}>
			<X />
		</Button>
	);
}

interface RowProps {
	icon?: { name: string; iconType: "svg" | "png"; subfolder?: string };
	title: ReactNode;
	detail?: ReactNode;
	children?: ReactNode;
}

function Row({ icon, title, detail, children }: RowProps) {
	return (
		<li className="group/row hover:bg-accent ease-out-quint -mx-2 flex items-center gap-2.5 rounded-lg px-2 py-1 transition-[background-color,opacity,translate] duration-300 starting:-translate-x-2 starting:opacity-0">
			{icon && <Icon {...icon} className="size-5 shrink-0 object-contain" />}
			<div className="min-w-0 flex-1">
				<p className="text-heading truncate text-sm font-semibold">{title}</p>
				{detail && <p className="text-muted-foreground truncate text-xs">{detail}</p>}
			</div>
			{children && <div className="flex shrink-0 items-center">{children}</div>}
		</li>
	);
}

function ModuleRow({ name, onRemove }: { name: ModuleName; onRemove: () => void }) {
	const t = useTranslations("Generator.Project");
	const title = getModuleTitle(name);
	const { summary, action, dialog } = useModuleOptions(name, title, true);

	return (
		<>
			<Row
				icon={{ name, iconType: getModuleIconType(name), subfolder: "modules" }}
				title={title}
				detail={summary.join(", ")}>
				{action}
				<RemoveButton label={t("remove", { name: title })} onClick={onRemove} />
			</Row>
			{dialog}
		</>
	);
}

interface PackageRowProps {
	pkg: SimpleNPMPackage;
	onRemove: () => void;
	onKindChange: (isDev: boolean) => void;
}

function PackageRow({ pkg, onRemove, onKindChange }: PackageRowProps) {
	const t = useTranslations("Generator");
	const reports = useVulnerabilities([pkg]);
	const report = reports[pkg.name];
	const severity = report && report.version === pkg.version ? highestSeverity(report) : null;

	return (
		<Row
			title={<span className="font-mono text-[0.8rem]">{pkg.name}</span>}
			detail={
				<span className="flex items-center gap-1.5">
					<span className="font-mono">{pkg.version}</span>
					<button
						type="button"
						title={t("Project.switchKind")}
						onClick={() => onKindChange(!pkg.dev)}
						className={cn(
							"cursor-pointer rounded px-1.5 py-px text-[11px] leading-4 font-semibold transition-colors",
							pkg.dev ? "bg-accent text-muted-foreground hover:text-heading" : "bg-active text-brand"
						)}>
						{pkg.dev ? t("ExtraPackages.Dependency.devShort") : t("ExtraPackages.Dependency.prodShort")}
					</button>
				</span>
			}>
			{severity && (
				<Tooltip>
					<TooltipTrigger asChild>
						<span className="text-warning p-1.5">
							<ShieldAlert
								aria-label={t("Vulnerabilities.found", {
									count: report.vulnerabilities.length,
									severity: t(`Vulnerabilities.severity.${severity}`)
								})}
								className="size-4"
							/>
						</span>
					</TooltipTrigger>
					<TooltipContent>{t("Project.vulnerableHint")}</TooltipContent>
				</Tooltip>
			)}
			<RemoveButton label={t("Project.remove", { name: pkg.name })} onClick={onRemove} />
		</Row>
	);
}

/** Modules most projects start with, offered while none is on */
const STARTER_MODULES: ModuleName[] = ["config", "swagger", "health", "typeorm", "throttler", "schedule"];

function StarterModules({ onAdd }: { onAdd: (name: ModuleName) => void }) {
	const t = useTranslations("Generator.Project");
	const { control } = useFormContext<GeneratorFormInputType>();
	const nestVersion = useWatch({ control, name: "nestVersion" }) as CompatibilitySelection["nestVersion"];
	const context = useChoiceContext();
	const available = STARTER_MODULES.filter(
		(name) =>
			isModuleSupported(name, { nestVersion, mainType: context.mainType, nodeVersion: context.nodeVersion }) &&
			hasAvailableChoices(name, context)
	);

	return (
		<div className="space-y-2.5">
			<p className="text-muted-foreground text-[13px] leading-snug">{t("noModules")}</p>
			<p className="text-heading text-xs font-bold">{t("starters")}</p>
			<ul className="grid grid-cols-2 gap-1.5">
				{available.map((name) => (
					<li key={name}>
						<button
							type="button"
							onClick={() => onAdd(name)}
							className="group/starter bg-card/70 hover:border-primary/50 focus-visible:ring-ring/50 flex w-full cursor-pointer items-center gap-2 rounded-lg border border-dashed py-1.5 pr-2 pl-2 text-left transition-colors outline-none focus-visible:ring-[3px]">
							<Icon
								name={name}
								iconType={getModuleIconType(name)}
								subfolder="modules"
								className="size-4 shrink-0 object-contain"
							/>
							<span className="text-heading min-w-0 flex-1 truncate text-[13px] font-semibold">
								{getModuleTitle(name)}
							</span>
							<Plus
								aria-hidden
								className="text-muted-foreground group-hover/starter:text-brand size-3.5 shrink-0 transition-colors"
							/>
						</button>
					</li>
				))}
			</ul>
		</div>
	);
}

/** NestJS, Node.js, platform, format and package manager: what the project is built on */
function ProjectBase() {
	const { control } = useFormContext<GeneratorFormInputType>();
	const [nestVersion, nodeVersion, mainType, moduleFormat, packageManager] = useWatch({
		control,
		name: ["nestVersion", "nodeVersion", "mainType", "moduleFormat", "packageManager"]
	});
	const facts = [
		`NestJS ${nestVersion ?? "12"}`,
		`Node.js ${nodeVersion}`,
		mainType && (mainTypeLabels[mainType as keyof typeof mainTypeLabels] ?? mainType),
		moduleFormat === "esm" ? "ESM" : "CommonJS",
		packageManager
	].filter(Boolean);
	return (
		<ul className="flex flex-wrap gap-1 pt-1">
			{facts.map((fact) => (
				<li
					key={fact}
					className="bg-accent text-heading animate-swap rounded-md px-1.5 py-0.5 text-[11px] font-semibold">
					{fact}
				</li>
			))}
		</ul>
	);
}

/** Modules listed before "Show all"; the rest open below them */
const VISIBLE_MODULES = 6;

function ModulesSection({ modules, onChange }: { modules: ModuleName[]; onChange: (modules: ModuleName[]) => void }) {
	const t = useTranslations("Generator");
	const [isShowingAll, setIsShowingAll] = useState(false);
	const list = useRef<HTMLUListElement>(null);
	const row = (name: ModuleName) => (
		<ModuleRow key={name} name={name} onRemove={() => onChange(modules.filter((module) => module !== name))} />
	);
	const rest = modules.slice(VISIBLE_MODULES);

	return (
		<Section
			title={t("Project.modules")}
			count={modules.length}
			className="flex min-h-0 flex-col"
			action={
				rest.length > 0 && (
					<Button
						type="button"
						variant="ghost"
						size="sm"
						className="text-brand h-8"
						aria-expanded={isShowingAll}
						onClick={() => {
							setIsShowingAll(!isShowingAll);
							list.current?.scrollTo({ top: 0, behavior: "smooth" });
						}}>
						{isShowingAll ? t("Project.showLess") : t("Project.showAll")}
						<ChevronDown
							aria-hidden
							className={cn("ease-out-quint transition-transform duration-300", isShowingAll && "rotate-180")}
						/>
					</Button>
				)
			}>
			{modules.length === 0 ? (
				<StarterModules onAdd={(name) => onChange([...modules, name])} />
			) : (
				<ul
					ref={list}
					className={cn(
						"-mr-1 min-h-0 [scrollbar-width:thin] overflow-y-auto pr-1",
						isShowingAll && "[mask-image:linear-gradient(to_bottom,black_calc(100%-2.5rem),transparent)] pb-6"
					)}>
					{modules.slice(0, VISIBLE_MODULES).map(row)}
					{rest.length > 0 && (
						<li
							inert={!isShowingAll}
							className={cn(
								"ease-out-quint grid transition-[grid-template-rows,opacity] duration-500",
								isShowingAll ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
							)}>
							<ul className="min-h-0 overflow-hidden">{rest.map(row)}</ul>
						</li>
					)}
				</ul>
			)}
		</Section>
	);
}

type FormPackage = NonNullable<GeneratorFormInputType["extraPackages"]>[number];

interface PackagesProps {
	packages: FormPackage[];
	onAdd: () => void;
	onChange: (packages: FormPackage[]) => void;
}

function PackagesSection({ packages, onAdd, onChange }: PackagesProps) {
	const t = useTranslations("Generator");
	return (
		<Section
			title={t("ExtraPackages.title")}
			className="shrink-0"
			count={packages.length}
			action={
				<Button type="button" variant="ghost" size="sm" className="h-8" onClick={onAdd}>
					<PackagePlus aria-hidden />
					{t("ExtraPackages.add")}
				</Button>
			}>
			{packages.length === 0 ? (
				<p className="text-muted-foreground text-[13px]">{t("ExtraPackages.description")}</p>
			) : (
				<ul className="-mr-1 max-h-36 [scrollbar-width:thin] overflow-y-auto pr-1">
					{packages.map((pkg) => (
						<PackageRow
							key={pkg.name}
							pkg={pkg}
							onRemove={() => onChange(packages.filter(({ name }) => name !== pkg.name))}
							onKindChange={(dev) =>
								onChange(packages.map((item) => (item.name === pkg.name ? { ...item, dev } : item)))
							}
						/>
					))}
				</ul>
			)}
		</Section>
	);
}

/** What the choices add up to, kept in view while choosing */
export function ProjectSummary({ onShowCategory, onAddPackage, footer }: Props) {
	const t = useTranslations("Generator");
	const { control, setValue } = useFormContext<GeneratorFormInputType>();
	const [projectName, architecture, validator, logger, linterFormatter, testRunner, docker] = useWatch({
		control,
		name: ["projectName", "architecture", "validator", "logger", "linterFormatter", "testRunner", "docker"]
	});
	const modules = (useWatch({ control, name: "modules" }) ?? []) as ModuleName[];
	const extraPackages = useWatch({ control, name: "extraPackages" }) ?? [];
	const update = { shouldDirty: true } as const;

	const choices = [
		architecture && {
			key: "architecture",
			category: ModuleCategory.ARCHITECTURE,
			icon: { name: architecture, iconType: "svg" as const, subfolder: "architecture" },
			title: t(`Architecture.${architecture}.title`)
		},
		validator && {
			key: "validator",
			category: ModuleCategory.VALIDATION,
			icon: { name: validator, iconType: "svg" as const, subfolder: "validator" },
			title: t(`Validator.${validator}.title`)
		},
		logger && {
			key: "logger",
			category: ModuleCategory.LOGGER,
			icon: { name: logger, iconType: "svg" as const, subfolder: "logger" },
			title: t(`Logger.${logger}.title`),
			remove: () => setValue("logger", null, update)
		},
		linterFormatter && {
			key: "linter",
			category: ModuleCategory.LINTER_FORMATTER,
			icon: {
				name: linterFormatter,
				iconType: linterFormatter === "eslint-prettier" ? ("png" as const) : ("svg" as const),
				subfolder: "linterFormatter"
			},
			title: t(`LinterFormatter.${linterFormatter}.title`),
			remove: () => {
				setValue("linterFormatter", null, update);
				setValue(
					"modules",
					modules.filter((module) => !linterFormatterRequiredModules.includes(module)),
					update
				);
			}
		},
		testRunner && {
			key: "test",
			category: ModuleCategory.TEST_RUNNER,
			icon: { name: testRunner, iconType: "svg" as const, subfolder: "testRunner" },
			title: t(`TestRunner.${testRunner}.title`),
			remove: () => setValue("testRunner", null, update)
		},
		docker && {
			key: "docker",
			category: ModuleCategory.INFRA,
			icon: { name: "docker", iconType: "svg" as const },
			title: "Docker",
			remove: () => setValue("docker", false, update)
		}
	].filter((choice) => Boolean(choice)) as {
		key: string;
		category: ModuleCategory;
		icon: RowProps["icon"];
		title: string;
		remove?: () => void;
	}[];

	return (
		<>
			<div className="shrink-0 space-y-1 pb-4">
				<h2 className="text-muted-foreground text-[13px] font-bold tracking-[0.07em] uppercase">
					{t("Project.title")}
				</h2>
				<p className="text-brand truncate font-mono text-base font-semibold">{projectName || "—"}</p>
				<ProjectBase />
			</div>

			<div className="flex min-h-0 flex-auto flex-col gap-5">
				<Section title={t("Project.choices")} className="shrink-0">
					<ul className="grid grid-cols-2 gap-1.5">
						{choices.map((choice) => (
							<li
								key={choice.key}
								className="group/row hover:border-border-strong ease-out-quint flex min-w-0 items-center gap-1.5 rounded-lg border py-1 pr-1 pl-2 transition-[border-color,opacity,scale] duration-300 starting:scale-95 starting:opacity-0">
								<button
									type="button"
									title={t(`Filter.categories.${choice.category}`)}
									onClick={() => onShowCategory(choice.category)}
									className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-0.5 text-left">
									{choice.icon && <Icon {...choice.icon} className="size-4 shrink-0 object-contain" />}
									<span className="text-heading truncate text-[13px] font-semibold">{choice.title}</span>
								</button>
								{choice.remove && (
									<button
										type="button"
										aria-label={t("Project.remove", { name: choice.title })}
										onClick={choice.remove}
										className="text-muted-foreground hover:text-heading grid size-5 shrink-0 cursor-pointer place-items-center rounded opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100">
										<X aria-hidden className="size-3.5" />
									</button>
								)}
							</li>
						))}
					</ul>
				</Section>

				<ModulesSection modules={modules} onChange={(next) => setValue("modules", next, update)} />

				<PackagesSection
					packages={extraPackages}
					onAdd={onAddPackage}
					onChange={(next) => setValue("extraPackages", next, update)}
				/>
			</div>

			<div className="shrink-0 space-y-3 border-t pt-4">{footer}</div>
		</>
	);
}
