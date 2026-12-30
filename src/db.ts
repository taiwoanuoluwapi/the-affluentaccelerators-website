import pg from "pg";
import { readFileSync } from "node:fs";
export interface Query {
  query<T = any>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}
export interface Database extends Query {
  transaction<T>(fn: (tx: Query) => Promise<T>): Promise<T>;
}
export const rows = async <T = any>(
  db: Query,
  sql: string,
  p: unknown[] = [],
) => (await db.query<T>(sql, p)).rows;
export const one = async <T = any>(db: Query, sql: string, p: unknown[] = []) =>
  (await rows<T>(db, sql, p))[0] ?? null;
export const json = (value: any) => JSON.stringify(value);
export function postgres(url: string): Database {
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  const wrap = (client: any): Query => ({
    query: async (sql, p) => client.query(sql, p),
  });
  return {
    query: async <T = any>(sql: string, p?: unknown[]) =>
      pool.query(sql, p as any[]) as unknown as Promise<{ rows: T[] }>,
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const result = await fn(wrap(client));
        await client.query("commit");
        return result;
      } catch (e) {
        await client.query("rollback");
        throw e;
      } finally {
        client.release();
      }
    },
  };
}
export async function migrate(db: Database, projectId: string) {
  if (!/^[\w-]{3,100}$/.test(projectId))
    throw new Error("Explicit preview project ID required");
  await db.transaction(async (tx) => {
    // Preview marker protects against accidental use of a different/new database after first initialization.
    await tx.query(
      "create table if not exists schema_migrations(name text primary key,applied_at timestamptz not null default now())",
    );
    await tx.query("lock table schema_migrations in exclusive mode");
    const applied = await one(
      tx,
      "select 1 from schema_migrations where name='001_preview.sql'",
    );
    if (!applied) {
      const existing = await one(
        tx,
        "select 1 from information_schema.tables where table_schema='public' and table_name not in ('schema_migrations','preview_environment') limit 1",
      );
      if (existing)
        throw new Error(
          "Refusing to initialize a nonempty database; use a new isolated preview database.",
        );
      const sql = readFileSync(
        new URL("../migrations/001_preview.sql", import.meta.url),
        "utf8",
      );
      for (const stmt of sql
        .split(/;\s*\n/)
        .map((s) => s.trim())
        .filter(Boolean))
        await tx.query(stmt);
      await tx.query(
        "insert into preview_environment(singleton,project_id,mode) values(true,$1,'preview')",
        [projectId],
      );
      await tx.query(
        "insert into schema_migrations(name) values('001_preview.sql')",
      );
    }
    const marker = await one(
      tx,
      "select project_id,mode from preview_environment where singleton",
    );
    if (marker?.project_id !== projectId || marker.mode !== "preview")
      throw new Error("Preview project marker mismatch.");
    if (
      !(await one(
        tx,
        "select 1 from schema_migrations where name='002_orders.sql'",
      ))
    ) {
      for (const s of readFileSync(
        new URL("../migrations/002_orders.sql", import.meta.url),
        "utf8",
      )
        .split(";")
        .filter((s) => s.trim()))
        await tx.query(s);
      await tx.query(
        "insert into schema_migrations(name) values('002_orders.sql')",
      );
    }
    if (!(await one(tx,"select 1 from schema_migrations where name='003_intake_files.sql'"))) {
      for (const stmt of readFileSync(new URL("../migrations/003_intake_files.sql", import.meta.url),"utf8").split(/;\s*\n/).map(x=>x.trim()).filter(Boolean)) await tx.query(stmt);
      await tx.query("insert into schema_migrations(name) values('003_intake_files.sql')");
    }
  });
}
export function previewDbConfig() {
  if (process.env.APP_MODE !== "preview")
    throw new Error("Only isolated preview mode is implemented.");
  const url = process.env.DATABASE_URL,
    host = process.env.PREVIEW_DB_HOST,
    id = process.env.PREVIEW_PROJECT_ID;
  if (!url || !host || !id)
    throw new Error(
      "Preview database host, project ID and DATABASE_URL required.",
    );
  const parsed = new URL(url);
  if (
    parsed.hostname !== host ||
    !["postgres:", "postgresql:"].includes(parsed.protocol)
  )
    throw new Error("Preview database host mismatch.");
  return { url, id };
}
