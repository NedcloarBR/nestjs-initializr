import Image from "next/image";
import { cn } from "@/lib/utils";

interface Props {
	name: string;
	iconType: "svg" | "png";
	subfolder?: string;
	className?: string;
}

/** Dark logos that disappear on the dark theme; each has a `<name>.dark.svg` beside it */
const DARK_VARIANTS = new Set([
	"database/mariadb",
	"database/mysql",
	"modules/husky",
	"modules/nestjs-prisma",
	"modules/prisma-standalone",
	"modules/repl",
	"modules/toolkit",
	"modules/typeorm",
	"packageManagers/npm"
]);

export function Icon({ name, iconType, subfolder, className }: Props) {
	const path = subfolder ? `${subfolder}/${name}` : name;
	const image = (src: string, variantClass?: string) => (
		<Image className={cn(className, variantClass)} src={src} alt={`${name} icon`} width={32} height={32} />
	);

	if (!DARK_VARIANTS.has(path)) return image(`/icons/${path}.${iconType}`);
	return (
		<>
			{image(`/icons/${path}.${iconType}`, "dark:hidden")}
			{image(`/icons/${path}.dark.svg`, "hidden dark:block")}
		</>
	);
}
