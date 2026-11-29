import os from "node:os";
import path from "node:path";

/**
 * Root of the running application: `dist` once built, `src` when running from source (tests).
 * Assets are copied next to the entry point.
 */
export const APP_ROOT = path.resolve(import.meta.dirname, "../..");

/**
 * Temporary projects are written outside the app tree so `nx serve` (tsc --watch) does not restart on every
 * generation; they are removed shortly after being zipped.
 */
export const GENERATED_ROOT = path.join(os.tmpdir(), "nestjs-initializr");
