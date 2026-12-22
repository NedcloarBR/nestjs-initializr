import type { GeneratedFile } from "../../../../../common/interfaces/index.js";

export const PAGINATION_DIR = "src/common/pagination";

/** `extraExports`: other files of the folder, such as the helper of an ORM */
export const paginationFiles = (extraExports: readonly string[] = []): GeneratedFile[] => [
	{
		name: "pagination.constants.ts",
		path: PAGINATION_DIR,
		content: `
export const DEFAULT_PAGE_SIZE = 20;
/** Caps what a client can ask for in one page */
export const MAX_PAGE_SIZE = 100;
`.trim()
	},
	{
		name: "page-query.dto.ts",
		path: PAGINATION_DIR,
		content: `
import { Type } from "class-transformer";
import { IsInt, IsOptional, Max, Min } from "class-validator";
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "./pagination.constants";

/** ?page=2&pageSize=50, turned into numbers by the validation pipe */
export class PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  public page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  public pageSize = DEFAULT_PAGE_SIZE;
}
`.trim()
	},
	{
		name: "paginated.ts",
		path: PAGINATION_DIR,
		content: `
import type { PageQueryDto } from "./page-query.dto";

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function toPage<T>(items: T[], total: number, { page, pageSize }: PageQueryDto): Paginated<T> {
  return { items, page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
}
`.trim()
	},
	{
		name: "index.ts",
		path: PAGINATION_DIR,
		content: ["page-query.dto", "paginated", ...extraExports, "pagination.constants"]
			.map((name) => `export * from "./${name}";`)
			.join("\n")
	}
];
