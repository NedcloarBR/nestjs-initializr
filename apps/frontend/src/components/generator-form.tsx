"use client";

import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { PackagePlus, RefreshCcw, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ChangeEvent, type ComponentProps, useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { GenerateError, generate, preview } from "@/actions";
import { getDebugSession } from "@/actions/debug";
import {
	defaultNestVersion,
	defaultNodeVersion,
	extraFields,
	mainTypeLabels,
	mainTypeNestVersions,
	mainTypes,
	moduleFormats,
	nestVersions,
	nodeVersions,
	packageManagers
} from "@/constants";
import { defaultArchitecture } from "@/constants/architectures";
import { getModuleTitle } from "@/constants/modules";
import { defaultValidator } from "@/constants/validators";
import { generatorFormSchema } from "@/forms/generator-form-schema";
import { useCompatibilityGuard } from "@/hooks/use-compatibility-guard";
import { useExtraPackages } from "@/hooks/use-extra-packages";
import { useSavedForm } from "@/hooks/use-saved-form";
import { formToConfig } from "@/lib/form-to-config";
import { createShareLink } from "@/lib/share-link";
import { checkVulnerabilities, type PackageVulnerabilityReport, vulnerableOnly } from "@/lib/vulnerabilities";
import type { GeneratorFormDataType, GeneratorFormInputType } from "@/types/form";
import { DebugModal } from "./debug/debug-modal";
import { ExtraField } from "./extra-field";
import { ExtraPackage } from "./extra-package";
import { GenerateBar, type PendingAction } from "./generate-bar";
import { Module } from "./module";
import type { ModuleFilter } from "./module/module-category-filter";
import { OptionPills } from "./option-pills";
import { ProjectPreview } from "./project-preview";
import { RecentHistory } from "./recent-history";
import {
	Button,
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
	Input,
	Tooltip,
	TooltipContent,
	TooltipTrigger
} from "./ui";
import { VulnerabilityDialog } from "./vulnerability-dialog";

const debugEnabled = process.env.NEXT_PUBLIC_DEBUG_ENABLED === "true";

function Panel({ className = "", ...props }: ComponentProps<"section">) {
	return (
		<section
			className={`border-border bg-card flex flex-col gap-4 rounded-xl border p-4 shadow-sm lg:h-[calc(100dvh-11.25rem)] lg:min-h-[32rem] ${className}`}
			{...props}
		/>
	);
}

function PanelHeader({
	title,
	description,
	children
}: {
	title: string;
	description: string;
	children?: React.ReactNode;
}) {
	return (
		<div className="flex items-start justify-between gap-2">
			<div className="space-y-1">
				<h2 className="text-xl font-semibold tracking-tight">{title}</h2>
				<p className="text-muted-foreground text-sm">{description}</p>
			</div>
			{children && <div className="flex shrink-0 gap-1">{children}</div>}
		</div>
	);
}

function IconAction({ label, icon, onClick }: { label: string; icon: React.ReactNode; onClick: () => void }) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="cursor-pointer"
					aria-label={label}
					onClick={onClick}>
					{icon}
				</Button>
			</TooltipTrigger>
			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	);
}

export function GeneratorForm() {
	const t = useTranslations("Generator");
	const defaultValues: GeneratorFormDataType = {
		projectName: t("FormSchema.projectName.default"),
		projectDescription: t("FormSchema.projectDescription.default"),
		nestVersion: defaultNestVersion,
		moduleFormat: "cjs",
		nodeVersion: defaultNodeVersion,
		mainType: "fastify",
		packageManager: "npm",
		modules: [],
		moduleOptions: {},
		extras: [],
		logger: null,
		validator: defaultValidator,
		architecture: defaultArchitecture,
		linterFormatter: null,
		docker: false,
		testRunner: null,
		extraPackages: []
	};
	const form = useForm<GeneratorFormInputType, unknown, GeneratorFormDataType>({
		resolver: standardSchemaResolver(generatorFormSchema(t)),
		defaultValues
	});
	const loadConfig = useSavedForm(form);
	useCompatibilityGuard(form);

	const fileInput = useRef<HTMLInputElement>(null);
	const [filter, setFilter] = useState<ModuleFilter>(null);
	const [searchTerm, setSearchTerm] = useState("");
	const [pending, setPending] = useState<PendingAction>(null);
	const [previewFiles, setPreviewFiles] = useState<Record<string, string> | null>(null);

	const [isOpenExtraPackageModal, setIsOpenExtraPackageModal] = useState(false);
	const { packages, fetchPackages, loading: packagesLoading } = useExtraPackages();
	const [debugSession, setDebugSession] = useState<{ id: string; values: GeneratorFormDataType } | null>(null);
	const [pendingGeneration, setPendingGeneration] = useState<{
		values: GeneratorFormDataType;
		reports: PackageVulnerabilityReport[];
	} | null>(null);

	const [nestVersion = defaultNestVersion, modules = [], docker, logger, linterFormatter, testRunner] = useWatch({
		control: form.control,
		name: ["nestVersion", "modules", "docker", "logger", "linterFormatter", "testRunner"]
	});
	const [moduleFormat = "cjs", nodeVersion = defaultNodeVersion, mainType = "fastify"] = useWatch({
		control: form.control,
		name: ["moduleFormat", "nodeVersion", "mainType"]
	});
	const selectedCount = modules.length + [docker, logger, linterFormatter, testRunner].filter(Boolean).length;

	useEffect(() => {
		if (isOpenExtraPackageModal && packages.length === 0) {
			fetchPackages();
		}
	}, [isOpenExtraPackageModal, packages.length, fetchPackages]);

	/** The generator answers in English for API clients; what the form knows is shown in the user's language */
	function describeRejection(detail: string): string {
		const unknown = /^Unknown modules: (.+)$/.exec(detail);
		if (!unknown) return detail;
		const modules = unknown[1].split(", ").map((name) => getModuleTitle(name));
		return t("Error.unknownModules", { modules: modules.join(", ") });
	}

	async function run(action: Exclude<PendingAction, null>, task: () => Promise<void>) {
		setPending(action);
		try {
			await task();
		} catch (error) {
			if (!(error instanceof GenerateError)) console.error(error);
			const { details, isRateLimited } = error instanceof GenerateError ? error : new GenerateError();
			if (isRateLimited) {
				toast.error(t("Error.rateLimited"));
				return;
			}
			toast.error(details.length > 0 ? t("Error.rejected") : t("Error.Generate"), {
				description: details.map(describeRejection).join(" ")
			});
		} finally {
			setPending(null);
		}
	}

	async function download(values: GeneratorFormDataType) {
		const name = await generate(values, "project");
		const { packageManager } = values;
		toast.success(t("Submit.done", { name }), {
			description: t("Submit.nextSteps", { command: `${packageManager} install` })
		});
	}

	const generateProject = (values: GeneratorFormDataType) =>
		run("project", async () => {
			const reports =
				values.extraPackages.length > 0 ? vulnerableOnly(await checkVulnerabilities(values.extraPackages)) : [];
			if (reports.length > 0) {
				setPendingGeneration({ values, reports });
				return;
			}
			await download(values);
		});

	function generatePending(upgrade: boolean) {
		if (!pendingGeneration) return;
		const { values, reports } = pendingGeneration;
		setPendingGeneration(null);
		const fixes = new Map(upgrade ? reports.map((report) => [report.name, report.recommendedVersion]) : []);
		const extraPackages = values.extraPackages.map((pkg) => ({ ...pkg, version: fixes.get(pkg.name) ?? pkg.version }));
		form.setValue("extraPackages", extraPackages);
		void run("project", () => download({ ...values, extraPackages }));
	}

	const saveConfig = (values: GeneratorFormDataType) =>
		run("config", async () => {
			toast.success(t("Submit.done", { name: await generate(values, "config") }));
		});

	const openPreview = (values: GeneratorFormDataType) =>
		run("preview", async () => setPreviewFiles(await preview(values)));

	async function share(values: GeneratorFormDataType) {
		try {
			await navigator.clipboard.writeText(createShareLink(formToConfig(values), window.location.href));
			toast.success(t("Submit.shared"));
		} catch {
			toast.error(t("Submit.shareFailed"));
		}
	}

	async function debug(values: GeneratorFormDataType) {
		const id = await getDebugSession();
		if (id) setDebugSession({ id, values });
	}

	async function handleConfigFile(event: ChangeEvent<HTMLInputElement>) {
		const { files } = event.target;
		const content = await files?.[0]?.text();
		event.target.value = "";
		if (content !== undefined) loadConfig(() => JSON.parse(content));
	}

	function handleReset() {
		const previous = form.getValues();
		form.reset(defaultValues);
		toast(t("Saved.reset"), { action: { label: t("Saved.undo"), onClick: () => form.reset(previous) } });
	}

	function showInvalidField() {
		toast.error(t("Error.invalidForm"));
	}

	const nestRequirement = (isAvailable: boolean) => (isAvailable ? undefined : t("Metadata.requiresNest12"));

	return (
		<Form {...form}>
			<form noValidate onSubmit={form.handleSubmit(generateProject, showInvalidField)}>
				<div
					id="generator-form"
					className="mx-auto grid w-full max-w-[2560px] grid-cols-1 gap-4 px-3 py-4 md:px-4 lg:grid-cols-12 lg:px-6 2xl:px-10">
					<Panel className="lg:col-span-4 xl:col-span-3">
						<PanelHeader title={t("Metadata.title")} description={t("Metadata.meta_description")} />

						<div className="-mx-1 min-h-0 flex-1 space-y-5 overflow-y-auto px-1 pb-1">
							<FormField
								name="projectName"
								control={form.control}
								render={({ field }) => (
									<FormItem>
										<FormLabel>{t("Metadata.name")}</FormLabel>
										<FormControl>
											<Input {...field} placeholder={t("FormSchema.projectName.default")} />
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>
							<FormField
								name="projectDescription"
								control={form.control}
								render={({ field }) => (
									<FormItem>
										<FormLabel>{t("Metadata.description")}</FormLabel>
										<FormControl>
											<Input {...field} placeholder={t("Metadata.description")} />
										</FormControl>
									</FormItem>
								)}
							/>
							<OptionPills
								name="nestVersion"
								label={t("Metadata.nestVersion")}
								hint={t(`Metadata.hints.nestVersion.${nestVersion}`)}
								options={nestVersions.map((value) => ({ value, label: `v${value}` }))}
							/>
							<OptionPills
								name="moduleFormat"
								label={t("Metadata.moduleFormat")}
								hint={t(`Metadata.hints.moduleFormat.${moduleFormat}`)}
								options={moduleFormats.map((value) => ({
									value,
									label: t(`Metadata.moduleFormats.${value}`),
									disabledReason: nestRequirement(value !== "esm" || nestVersion === "12")
								}))}
							/>
							<OptionPills
								name="nodeVersion"
								label={t("Metadata.nodeVersion")}
								hint={t(`Metadata.hints.nodeVersion.${nodeVersion}`)}
								options={nodeVersions.map((value) => ({ value, label: value }))}
							/>
							<OptionPills
								name="mainType"
								label={t("Metadata.mainType")}
								hint={t(`Metadata.hints.mainType.${mainType}`)}
								options={mainTypes.map((value) => ({
									value,
									label: mainTypeLabels[value],
									disabledReason: nestRequirement(mainTypeNestVersions[value].includes(nestVersion))
								}))}
							/>
							<OptionPills
								name="packageManager"
								label={t("Metadata.packageManager")}
								options={packageManagers.map((value) => ({
									value,
									label: value,
									icon: { name: value, subfolder: "packageManagers" }
								}))}
							/>
							<fieldset className="space-y-2">
								<legend className="text-sm font-medium">{t("Extra.title")}</legend>
								<p className="text-muted-foreground text-xs">{t("Extra.help")}</p>
								<div className="space-y-2">
									{extraFields(t).map((extra) => (
										<ExtraField key={extra.name} {...extra} />
									))}
								</div>
							</fieldset>
						</div>

						<div className="border-border flex items-center justify-between border-t pt-3">
							<RecentHistory loadData={(data) => loadConfig(() => data)} />
							<IconAction
								label={t("ActionsTooltip.loadConfig")}
								icon={<Upload />}
								onClick={() => fileInput.current?.click()}
							/>
							<IconAction label={t("ActionsTooltip.resetConfig")} icon={<RefreshCcw />} onClick={handleReset} />
							<input
								ref={fileInput}
								className="hidden"
								id="fileUpload"
								type="file"
								accept=".json"
								onChange={handleConfigFile}
							/>
						</div>
					</Panel>

					<Panel className="lg:col-span-8 xl:col-span-6">
						<PanelHeader title={t("Modules.title")} description={t("Modules.description")} />
						<Module.TermFilter value={searchTerm} onChange={setSearchTerm} />
						<Module.CategoryFilter value={filter} selectedCount={selectedCount} onSelect={setFilter} />
						<div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-1">
							<Module.List filter={filter} term={searchTerm} />
						</div>
					</Panel>

					<Panel className="lg:col-span-12 lg:h-auto lg:min-h-0 xl:col-span-3 xl:h-[calc(100dvh-11.25rem)] xl:min-h-[32rem]">
						<PanelHeader title={t("ExtraPackages.title")} description={t("ExtraPackages.description")} />
						<Button
							variant="outline"
							size="sm"
							className="w-full cursor-pointer bg-transparent"
							type="button"
							onClick={() => setIsOpenExtraPackageModal(true)}>
							<PackagePlus aria-hidden />
							{t("ExtraPackages.add")}
						</Button>
						<div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-1">
							<ExtraPackage.List />
						</div>
					</Panel>
				</div>

				<GenerateBar
					pending={pending}
					onPreview={form.handleSubmit(openPreview, showInvalidField)}
					onShare={form.handleSubmit(share, showInvalidField)}
					onSaveConfig={form.handleSubmit(saveConfig, showInvalidField)}
					onDebug={debugEnabled ? form.handleSubmit(debug, showInvalidField) : undefined}
				/>
			</form>

			<ExtraPackage.Modal
				packages={packages}
				loading={packagesLoading}
				isOpen={isOpenExtraPackageModal}
				onOpenChange={() => setIsOpenExtraPackageModal((prev) => !prev)}
				fetchPackages={fetchPackages}
			/>

			<ProjectPreview
				files={previewFiles}
				onClose={() => setPreviewFiles(null)}
				onGenerate={() => {
					setPreviewFiles(null);
					void form.handleSubmit(generateProject, showInvalidField)();
				}}
			/>

			<DebugModal
				debugId={debugSession?.id ?? ""}
				isOpen={debugSession !== null}
				onOpenChange={() => setDebugSession(null)}
				dataToDebug={debugSession?.values ?? defaultValues}
			/>

			<VulnerabilityDialog
				reports={pendingGeneration?.reports ?? []}
				onOpenChange={(open) => !open && setPendingGeneration(null)}
				onUpgradeAndGenerate={() => generatePending(true)}
				onGenerateAnyway={() => generatePending(false)}
			/>
		</Form>
	);
}
