import { runtimeFile } from "../../../runtime-files.js";

/**
 * Upstream Hub's journal, then this fork's own. Each journal keeps its own tracking table, because
 * both migrators skip every migration that is not newer than the newest one their table records.
 */
export const MIGRATION_JOURNALS = [
  { folder: runtimeFile("drizzle"), table: "__drizzle_migrations" },
  { folder: runtimeFile("drizzle-fork"), table: "__fork_migrations" },
] as const;
