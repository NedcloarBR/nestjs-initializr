import { Settings2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useController, useFormContext, useWatch } from "react-hook-form";
import { moduleOptions } from "@/constants/module-options";
import {
	dockerRequiredModules,
	linterFormatterRequiredModules,
	type ModuleName,
	moduleConflicts,
	moduleDependencies
} from "@/constants/modules";
import { type CompatibilitySelection, isModuleSupported } from "@/constants/nest-versions";
import type { Dependency } from "@/types/module";
import {
	Button,
	Card,
	CardDescription,
	CardFooter,
	CardTitle,
	FormControl,
	Icon,
	ScrollArea,
	Separator,
	Switch,
	Tooltip,
	TooltipContent,
	TooltipTrigger
} from "../ui";
import { ModuleOptionsDialog } from "./module-options-dialog";

interface Props {
	title: string;
	name: ModuleName;
	description: string;
	iconType: "svg" | "png";
	dependsOn?: string | string[];
	conflicts?: string | string[];
}

export function ModuleCard({ title, name, description, dependsOn, conflicts, iconType }: Props) {
	const t = useTranslations("Generator.Modules");
	const tOptions = useTranslations("Generator.ModuleOptions");
	const { control } = useFormContext();
	const { field } = useController({
		name: "modules",
		control
	});

	const { field: dockerField } = useController({
		name: "docker"
	});

	const { field: linterFormatterField } = useController({
		name: "linterFormatter"
	});

	const [nestVersion, moduleFormat, nodeVersion, mainType] = useWatch({
		control,
		name: ["nestVersion", "moduleFormat", "nodeVersion", "mainType"]
	}) as [
		CompatibilitySelection["nestVersion"],
		CompatibilitySelection["moduleFormat"],
		string,
		CompatibilitySelection["mainType"]
	];
	const isUnsupported = !isModuleSupported(name, { nestVersion, moduleFormat, nodeVersion, mainType });

	const dockerIsMissing = dockerRequiredModules.includes(name) && !dockerField.value;

	const anotherLinterFormatterEnabled = linterFormatterRequiredModules.includes(name) && !linterFormatterField.value;

	const isSelected = field.value?.includes(name);

	const options = moduleOptions[name];
	const [isOptionsOpen, setIsOptionsOpen] = useState(false);

	const isDisabledModules = dependsOn
		? Array.isArray(dependsOn)
			? !dependsOn.every((dep) => field.value?.includes(dep))
			: !field.value?.includes(dependsOn)
		: false;

	const conflictingModules =
		moduleConflicts[name] || (conflicts ? (Array.isArray(conflicts) ? conflicts : [conflicts]) : []);
	const hasActiveConflict = conflictingModules.some((mod) => field.value?.includes(mod));

	const isDisabled =
		isUnsupported ||
		isDisabledModules ||
		dockerIsMissing ||
		anotherLinterFormatterEnabled ||
		(hasActiveConflict && !isSelected);

	function findDependents(moduleName: ModuleName, currentModules: ModuleName[]): ModuleName[] {
		const dependents: Set<ModuleName> = new Set();

		function dependencyBroken(dependency: Dependency, activeModules: ModuleName[]): boolean {
			if (dependency.type === "AND") {
				return !dependency.modules.every((m) => activeModules.includes(m));
			}

			if (dependency.type === "OR") {
				return !dependency.modules.some((m) => activeModules.includes(m));
			}

			return false;
		}

		function find(module: ModuleName) {
			for (const [mod, dependency] of Object.entries(moduleDependencies) as [ModuleName, Dependency][]) {
				if (!currentModules.includes(mod)) continue;

				if (!dependency.modules.includes(module)) continue;

				if (dependencyBroken(dependency, currentModules)) {
					dependents.add(mod);
					find(mod);
				}
			}
		}

		find(moduleName);

		return Array.from(dependents);
	}

	function toggleModule() {
		let updatedModules: ModuleName[] = [];

		if (isSelected) {
			updatedModules = field.value.filter((mod: ModuleName) => mod !== name);

			const toRemove = findDependents(name, updatedModules);

			updatedModules = updatedModules.filter((mod) => !toRemove.includes(mod));
		} else {
			updatedModules = [...field.value, name];
			if (options) setIsOptionsOpen(true);
		}

		field.onChange(updatedModules);
	}

	// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: <>
	function getTooltipMessage() {
		const missingMessages: string[] = [];

		if (isUnsupported) missingMessages.push(t("unsupported", { nestVersion, nodeVersion, mainType }));

		if (dockerIsMissing) missingMessages.push(t("dockerMissing"));
		if (anotherLinterFormatterEnabled) missingMessages.push(t("anotherLinterFormatterEnabled"));

		if (hasActiveConflict) {
			const conflicts = conflictingModules.filter((mod) => field.value?.includes(mod));
			missingMessages.push(`Conflicts with: ${conflicts.join(", ")}`);
		}

		const hasDepends = Boolean(dependsOn && (Array.isArray(dependsOn) ? dependsOn.length : true));

		if (hasDepends) {
			const ModuleNames = Array.isArray(dependsOn) ? dependsOn.join(", ") : (dependsOn ?? "");
			missingMessages.push(t("dependsOn", { ModuleNames }));
		}

		// biome-ignore lint/suspicious/noArrayIndexKey: <>
		return missingMessages.length > 0 ? missingMessages.map((msg, i) => <div key={i}>{msg}</div>) : null;
	}

	return (
		<Card className="group relative flex h-48 w-full flex-col justify-between overflow-hidden p-3 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/5">
			<div className="absolute inset-0 bg-linear-to-br from-primary/5 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

			<div className="relative flex flex-col gap-1.5 overflow-hidden">
				<CardTitle className="flex items-center justify-center gap-2 text-base transition-colors group-hover:text-primary">
					<div className="rounded-lg bg-primary/10 p-1.5 transition-all duration-300 group-hover:scale-110 group-hover:bg-primary/20">
						<Icon name={name} iconType={iconType} subfolder="modules" className="size-6" />
					</div>
					{title}
				</CardTitle>
				<Separator className="transition-colors group-hover:bg-primary/20" />
				<ScrollArea className="h-20 overflow-hidden pr-2">
					<CardDescription className="text-xs leading-relaxed">{description}</CardDescription>
				</ScrollArea>
			</div>

			<CardFooter className="relative flex items-center justify-center p-0 pt-2">
				<FormControl>
					<Tooltip>
						<TooltipTrigger className="cursor-help" asChild>
							<span>
								<Switch
									className="cursor-pointer"
									checked={isSelected}
									disabled={isDisabled}
									onCheckedChange={toggleModule}
								/>
							</span>
						</TooltipTrigger>
						{isDisabled && <TooltipContent>{getTooltipMessage()}</TooltipContent>}
					</Tooltip>
				</FormControl>
				{options && isSelected && (
					<>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="absolute right-0 cursor-pointer"
							onClick={() => setIsOptionsOpen(true)}>
							<Settings2 className="size-4" />
							<span className="sr-only">{tOptions("configure", { module: title })}</span>
						</Button>
						<ModuleOptionsDialog
							module={name}
							title={title}
							options={options}
							isOpen={isOptionsOpen}
							onOpenChange={setIsOptionsOpen}
						/>
					</>
				)}
			</CardFooter>
		</Card>
	);
}
