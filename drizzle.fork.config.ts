import { defineConfig } from "drizzle-kit";

// The fork's own tables, migrated from their own folder and tracking table (`__fork_migrations`)
// so upstream's `drizzle/` journal never has to make room for them.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/paseo-connector/schema.ts",
  out: "./drizzle-fork",
  migrations: { table: "__fork_migrations", schema: "drizzle" },
});
