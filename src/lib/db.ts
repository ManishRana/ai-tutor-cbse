import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema';

// Lazy init: the client is only created on first use, so importing this
// module (tests, `next build`) never requires DATABASE_URL to be set.
type DB = ReturnType<typeof create>;
function create() {
  return drizzle(neon(process.env.DATABASE_URL!), { schema });
}
let cached: DB | undefined;

export const db: DB = new Proxy({} as DB, {
  get(_target, prop) {
    cached ??= create();
    const value = Reflect.get(cached, prop);
    return typeof value === 'function' ? value.bind(cached) : value;
  },
});
