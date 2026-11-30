/**
 * In-memory stand-in for the slice of the Supabase client the profile library
 * uses. Test-only: it is imported by `*.test.ts` files and nothing else.
 * It models rows and storage objects and the query shapes used by
 * `characters.ts` and `story-copy.ts`, and nothing more.
 */

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string } | null; count?: number };

interface QueryState {
  table: string;
  op: 'select' | 'insert' | 'update' | 'delete';
  payload: Row | Row[] | null;
  eq: [string, unknown][];
  inList: [string, unknown[]][];
  orderBy: string | null;
  count: boolean;
  head: boolean;
}

export interface StoredObject {
  bytes: Uint8Array;
  contentType?: string | undefined;
}

export class FakeDb {
  tables: Record<string, Row[]> = {};
  buckets: Record<string, Map<string, StoredObject>> = {};
  /** Make inserts into this table fail with this message. */
  failInsert: Record<string, string> = {};
  /** Make uploads whose path starts with one of these prefixes fail. */
  failUploadPrefix: string[] = [];
  private seq = 0;

  seed(table: string, rows: Row[]): void {
    this.tables[table] = [...(this.tables[table] ?? []), ...rows];
  }

  putObject(bucket: string, path: string, bytes: Uint8Array, contentType?: string): void {
    (this.buckets[bucket] ??= new Map()).set(path, { bytes, contentType });
  }

  objectPaths(bucket: string): string[] {
    return [...(this.buckets[bucket]?.keys() ?? [])].sort();
  }

  nextId(): string {
    this.seq += 1;
    return `00000000-0000-4000-8000-${String(this.seq).padStart(12, '0')}`;
  }

  from(table: string): QueryBuilder {
    return new QueryBuilder(this, {
      table, op: 'select', payload: null, eq: [], inList: [], orderBy: null, count: false, head: false,
    });
  }

  storage = {
    from: (bucket: string) => ({
      upload: async (path: string, bytes: Uint8Array, options?: { contentType?: string }) => {
        if (this.failUploadPrefix.some((prefix) => path.startsWith(prefix))) {
          return { data: null, error: { message: 'upload failed' } };
        }
        const objects = (this.buckets[bucket] ??= new Map());
        if (objects.has(path)) return { data: null, error: { message: 'already exists' } };
        objects.set(path, { bytes, contentType: options?.contentType });
        return { data: { path }, error: null };
      },
      download: async (path: string) => {
        const found = this.buckets[bucket]?.get(path);
        if (found === undefined) return { data: null, error: { message: 'not found' } };
        const copy = found.bytes.slice();
        return {
          data: {
            arrayBuffer: async () => copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength),
          },
          error: null,
        };
      },
      remove: async (paths: string[]) => {
        for (const path of paths) this.buckets[bucket]?.delete(path);
        return { data: paths.map((name) => ({ name })), error: null };
      },
      list: async (folder: string) => {
        const prefix = folder === '' ? '' : `${folder.replace(/\/$/, '')}/`;
        const children = new Map<string, boolean>();
        for (const path of this.buckets[bucket]?.keys() ?? []) {
          if (!path.startsWith(prefix)) continue;
          const rest = path.slice(prefix.length);
          const slash = rest.indexOf('/');
          if (slash === -1) children.set(rest, true);
          else if (!children.has(rest.slice(0, slash))) children.set(rest.slice(0, slash), false);
        }
        return {
          data: [...children].map(([name, isFile]) => ({ name, id: isFile ? `id-${name}` : null })),
          error: null,
        };
      },
    }),
  };
}

class QueryBuilder implements PromiseLike<Result> {
  private mode: 'one' | 'maybe' | null = null;

  constructor(private readonly db: FakeDb, private readonly state: QueryState) {}

  select(_columns?: string, options?: { count?: string; head?: boolean }): this {
    if (options?.count !== undefined) this.state.count = true;
    if (options?.head === true) this.state.head = true;
    return this;
  }
  insert(payload: Row | Row[]): this { this.state.op = 'insert'; this.state.payload = payload; return this; }
  update(payload: Row): this { this.state.op = 'update'; this.state.payload = payload; return this; }
  delete(): this { this.state.op = 'delete'; return this; }
  eq(column: string, value: unknown): this { this.state.eq.push([column, value]); return this; }
  in(column: string, values: unknown[]): this { this.state.inList.push([column, values]); return this; }
  order(column: string): this { this.state.orderBy = column; return this; }
  maybeSingle(): this { this.mode = 'maybe'; return this; }
  single(): this { this.mode = 'one'; return this; }

  then<R1 = Result, R2 = never>(
    onfulfilled?: ((value: Result) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return Promise.resolve(this.run()).then(onfulfilled, onrejected);
  }

  private matches(row: Row): boolean {
    return this.state.eq.every(([column, value]) => row[column] === value)
      && this.state.inList.every(([column, values]) => values.includes(row[column]));
  }

  private run(): Result {
    const { table, op } = this.state;
    const rows = (this.db.tables[table] ??= []);
    if (op === 'insert') {
      const failure = this.db.failInsert[table];
      if (failure !== undefined) return { data: null, error: { message: failure } };
      const incoming = Array.isArray(this.state.payload) ? this.state.payload : [this.state.payload as Row];
      const created = incoming.map((row) => ({
        id: this.db.nextId(),
        created_at: '2026-11-26T00:00:00.000Z',
        updated_at: '2026-11-26T00:00:00.000Z',
        ...row,
      }));
      rows.push(...created);
      return this.shape(created);
    }
    if (op === 'update') {
      const hit = rows.filter((row) => this.matches(row));
      for (const row of hit) Object.assign(row, this.state.payload as Row);
      return this.shape(hit);
    }
    if (op === 'delete') {
      const hit = rows.filter((row) => this.matches(row));
      this.db.tables[table] = rows.filter((row) => !hit.includes(row));
      return this.shape(hit);
    }
    let hit = rows.filter((row) => this.matches(row));
    const orderBy = this.state.orderBy;
    if (orderBy !== null) {
      hit = [...hit].sort((a, b) => String(a[orderBy]).localeCompare(String(b[orderBy])));
    }
    if (this.state.head) return { data: null, error: null, count: hit.length };
    const result = this.shape(hit);
    return this.state.count ? { ...result, count: hit.length } : result;
  }

  private shape(hit: Row[]): Result {
    if (this.mode === 'maybe') return { data: hit[0] ?? null, error: null };
    if (this.mode === 'one') {
      return hit.length === 1
        ? { data: hit[0], error: null }
        : { data: null, error: { message: 'no single row' } };
    }
    return { data: hit, error: null };
  }
}

export const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
