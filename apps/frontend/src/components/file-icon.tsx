import Image from "next/image";
import { FILE_EXTENSIONS, FILE_NAMES, LIGHT_VARIANTS } from "@/constants/file-icons";
import { FOLDER_ALIASES, FOLDER_ICONS } from "@/constants/folder-icons";
import { cn } from "@/lib/utils";

/** Whole name first, then the longest known extension, as Material Icon Theme does in the editor */
function fileIconOf(path: string): string {
	const name = (path.split("/").pop() ?? path).toLowerCase();
	if (FILE_NAMES[name]) return FILE_NAMES[name];
	const parts = name.split(".");
	for (let index = 1; index < parts.length; index++) {
		const icon = FILE_EXTENSIONS[parts.slice(index).join(".")];
		if (icon) return icon;
	}
	return "file";
}

function ThemeIcon({ src, className }: { src: string; className?: string }) {
	return <Image src={src} alt="" aria-hidden width={16} height={16} className={cn("size-4 shrink-0", className)} />;
}

export function FileIcon({ path, className }: { path: string; className?: string }) {
	const icon = fileIconOf(path);
	const light = LIGHT_VARIANTS[icon];
	if (!light) return <ThemeIcon src={`/icons/files/${icon}.svg`} className={className} />;
	return (
		<>
			<ThemeIcon src={`/icons/files/${light}.svg`} className={cn("dark:hidden", className)} />
			<ThemeIcon src={`/icons/files/${icon}.svg`} className={cn("hidden dark:block", className)} />
		</>
	);
}

/** Folders by what they hold, with the icons of Material Icon Theme */
export function FolderIcon({ name, isOpen, className }: { name: string; isOpen: boolean; className?: string }) {
	const icon = FOLDER_ICONS[name] ?? FOLDER_ALIASES[name];
	const file = `folder${icon ? `-${icon}` : ""}${isOpen ? "-open" : ""}`;
	return <ThemeIcon src={`/icons/folders/${file}.svg`} className={className} />;
}
