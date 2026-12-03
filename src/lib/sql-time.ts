import { Prisma } from "@prisma/client";

/**
 * Current time for raw SQL, as UTC wall-clock time.
 *
 * Prisma stores every DateTime in `timestamp without time zone` columns as UTC.
 * Plain `now()` follows the Postgres server's own timezone (e.g. Asia/Kolkata on the
 * VPS), so comparing it with our columns is off by the server's offset — that made
 * every new attempt look 5½ hours old and the worker submitted it instantly.
 *
 * Always use SQL_NOW instead of now() / CURRENT_TIMESTAMP in raw queries.
 */
export const SQL_NOW = Prisma.sql`(now() AT TIME ZONE 'UTC')`;
