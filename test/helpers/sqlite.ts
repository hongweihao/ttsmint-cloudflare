import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");

export function createTestDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  const dir = resolve(import.meta.dirname, "../../migrations");
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
    sqlite.exec(readFileSync(resolve(dir, file), "utf8"));
  }

  function prepare(sql: string) {
    let values: (string | number | null)[] = [];
    return {
      bind(...args: (string | number | null)[]) {
        values = args;
        return this;
      },
      async first(column?: string) {
        const row = sqlite.prepare(sql).get(...values);
        return row ? (column ? row[column] : row) : null;
      },
      async all() {
        return { results: sqlite.prepare(sql).all(...values), success: true, meta: {} };
      },
      execute() {
        const result = sqlite.prepare(sql).run(...values);
        return { success: true, meta: { changes: Number(result.changes) }, results: [] };
      },
      async run() {
        return this.execute();
      },
    };
  }

  let pending: Promise<unknown> = Promise.resolve();
  const db = {
    prepare,
    batch(statements: ReturnType<typeof prepare>[]) {
      const operation = pending.then(() => {
        sqlite.exec("BEGIN IMMEDIATE");
        try {
          const results = statements.map((statement) => statement.execute());
          sqlite.exec("COMMIT");
          return results;
        } catch (error) {
          sqlite.exec("ROLLBACK");
          throw error;
        }
      });
      pending = operation.catch(() => {});
      return operation;
    },
  } as unknown as D1Database;

  return { sqlite, db };
}

export function createMemoryR2Bucket() {
  const files = new Map<string, { bytes: Uint8Array; etag: string }>();

  const bucket = {
    files,
    async put(key: string, value: ArrayBuffer | Uint8Array | string) {
      const bytes = typeof value === "string"
        ? new TextEncoder().encode(value)
        : value instanceof Uint8Array ? new Uint8Array(value) : new Uint8Array(value);
      const etag = `"etag-${key.replace(/[^a-z0-9]/gi, "").slice(0, 12)}-${bytes.byteLength}"`;
      files.set(key, { bytes, etag });
      return { key, size: bytes.byteLength, etag };
    },
    async head(key: string) {
      const entry = files.get(key);
      if (!entry) return null;
      return { key, size: entry.bytes.byteLength, etag: entry.etag };
    },
    async get(key: string, options?: { range?: { offset: number; length: number } }) {
      const entry = files.get(key);
      if (!entry) return null;
      const slice = options?.range
        ? entry.bytes.subarray(options.range.offset, options.range.offset + options.range.length)
        : entry.bytes;
      return {
        key,
        size: entry.bytes.byteLength,
        etag: entry.etag,
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(slice);
            controller.close();
          },
        }),
        async arrayBuffer() {
          return slice.slice().buffer;
        },
      };
    },
    async delete(keys: string | string[]) {
      for (const key of Array.isArray(keys) ? keys : [keys]) files.delete(key);
    },
  };

  return bucket as unknown as R2Bucket & { files: Map<string, { bytes: Uint8Array; etag: string }> };
}
