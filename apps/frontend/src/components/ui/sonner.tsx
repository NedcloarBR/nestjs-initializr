"use client";

import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { Spinner } from "./spinner";

/** Notices explain changes the form made by itself, so they stay long enough to be read and all show at once */
const READING_TIME_MS = 8000;

const Toaster = ({ ...props }: ToasterProps) => {
	const { resolvedTheme = "dark" } = useTheme();

	return (
		<Sonner
			theme={resolvedTheme as ToasterProps["theme"]}
			position="bottom-right"
			expand={true}
			visibleToasts={5}
			gap={10}
			closeButton={true}
			duration={READING_TIME_MS}
			icons={{
				info: <Info className="text-info size-4" />,
				success: <CircleCheck className="text-success size-4" />,
				warning: <TriangleAlert className="text-warning size-4" />,
				error: <CircleAlert className="text-destructive size-4" />,
				loading: <Spinner className="size-4" />
			}}
			toastOptions={{
				classNames: {
					toast:
						"!bg-popover !border-border-strong !rounded-xl !shadow-[0_16px_40px_-16px_rgb(0_0_0/0.45)] !items-start !gap-3 !py-3.5 !pr-4 !pl-4",
					title: "!text-heading !text-[13.5px] !leading-snug !font-semibold",
					description: "!text-muted-foreground !text-[13px] !leading-snug",
					icon: "!mt-0.5",
					closeButton: "!bg-popover !border-border-strong !text-muted-foreground hover:!text-heading",
					actionButton: "!bg-primary-gradient !text-primary-foreground !rounded-lg !font-bold"
				}
			}}
			{...props}
		/>
	);
};

export { Toaster };
