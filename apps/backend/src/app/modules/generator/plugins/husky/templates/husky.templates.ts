import type { LinterFormatter } from "../../../../../constants/linter-formatters.js";
/**
 * Husky templates - Generates Git hooks configuration with lint-staged and commitlint
 */

export const HUSKY_HOOKS = ["pre-commit", "commit-msg", "pre-push"] as const;
export type HuskyHook = (typeof HUSKY_HOOKS)[number];

export const COMMIT_CONVENTIONS = ["angular", "conventional"] as const;
export type CommitConvention = (typeof COMMIT_CONVENTIONS)[number];

function prePushContent(packageManager: "npm" | "yarn" | "pnpm", withTests: boolean): string {
	const separator = packageManager === "npm" ? " --" : "";
	const build = `${packageManager} run build`;
	return withTests ? `${build}\n${packageManager} run test${separator} --passWithNoTests` : build;
}

export function huskyHooksTemplates(packageManager: "npm" | "yarn" | "pnpm", withTests: boolean) {
	const runner = packageManager === "npm" ? "npx" : packageManager;
	return {
		"pre-commit": {
			name: "pre-commit",
			path: ".husky",
			content: `${runner} lint-staged`
		},
		"commit-msg": {
			name: "commit-msg",
			path: ".husky",
			content: `${runner} commitlint --config .commitlintrc.json --edit "$1"`
		},
		"pre-push": {
			name: "pre-push",
			path: ".husky",
			content: prePushContent(packageManager, withTests)
		}
	};
}

const ESLINT_PRETTIER_LINT_STAGED = `
{
  "*.{js,ts,jsx,tsx}": [
    "eslint --fix",
    "prettier --write"
  ],
  "*.{json,md,yml,yaml}": [
    "prettier --write"
  ]
}
`;

const OXLINT_PRETTIER_LINT_STAGED = `
{
  "*.{js,ts,jsx,tsx}": [
    "oxlint --type-aware --fix",
    "prettier --write"
  ],
  "*.{json,md,yml,yaml}": [
    "prettier --write"
  ]
}
`;

const lintStagedConfigs: Record<LinterFormatter, string> = {
	biome: `
{
  "*.{js,ts,cjs,mjs,d.cts,d.mts,jsx,tsx,json,jsonc}": [
    "biome check --write --no-errors-on-unmatched --files-ignore-unknown=true"
  ]
}
`,
	"eslint-prettier": ESLINT_PRETTIER_LINT_STAGED,
	"oxlint-prettier": OXLINT_PRETTIER_LINT_STAGED
};

const ANGULAR_COMMITLINT = `
{
  "extends": ["@commitlint/config-angular"],
  "rules": {
    "subject-case": [2, "always", ["sentence-case", "start-case", "pascal-case", "upper-case", "lower-case"]],
    "type-enum": [
      2,
      "always",
      ["build", "chore", "ci", "docs", "feat", "fix", "perf", "refactor", "revert", "style", "test", "types"]
    ]
  }
}
`;

const commitlintConfigs: Record<CommitConvention, string> = {
	angular: ANGULAR_COMMITLINT,
	conventional: `{ "extends": ["@commitlint/config-conventional"] }`
};

export function huskyConfigTemplates(linterFormatter: LinterFormatter | undefined, convention: CommitConvention) {
	return {
		commitlint: {
			name: ".commitlintrc.json",
			path: "",
			content: commitlintConfigs[convention].trim()
		},
		lintStaged: {
			name: ".lintstagedrc.json",
			path: "",
			content: lintStagedConfigs[linterFormatter ?? "eslint-prettier"].trim()
		}
	};
}
