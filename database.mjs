import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const schema = readFileSync(new URL('./migrations/0001_initial.sql', import.meta.url), 'utf8');

export function localDatabase(path) {
  const database = new DatabaseSync(path);
  database.exec(schema);
  return {
    prepare(sql) {
      const query = database.prepare(sql);
      return {
        bind(...values) {
          return {
            all: () => ({ results: query.all(...values) }),
            first: () => query.get(...values) ?? null,
            run: () => ({ meta: { changes: query.run(...values).changes } }),
          };
        },
      };
    },
    close: () => database.close(),
  };
}
