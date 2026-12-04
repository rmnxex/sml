import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function testDatabase() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../drizzle/0000_inquiries.sql', import.meta.url), 'utf8'));
  return {
    close: () => sqlite.close(),
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      function query(parameters) {
        return {
          bind: (...values) => query(values),
          first: async () => statement.get(...parameters) ?? null,
          all: async () => ({ results: statement.all(...parameters) }),
        };
      }
      return query([]);
    },
  };
}
