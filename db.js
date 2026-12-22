import pg from "pg";
import { is_test_run, require_test_database } from "./test_guard.js";

const { Pool } = pg;

// Database unreachable: 503, not 500.
export class DatabaseUnavailable extends Error {
    constructor(cause) {
        super("The database is unavailable");
        this.name = "DatabaseUnavailable";
        this.cause = cause;
    }
}

const UNREACHABLE = new Set(["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT",
                             "ECONNRESET", "EHOSTUNREACH", "EPIPE"]);

// PG error classes: 08 connection, 28 auth, 53 resources, 57 shutdown. Anything else is our bug.
const UNAVAILABLE_CLASSES = new Set(["08", "28", "53", "57"]);

function is_unavailable(err) {
    if (UNREACHABLE.has(err.code)) return true;
    if (typeof err.code === "string" && UNAVAILABLE_CLASSES.has(err.code.slice(0, 2))) return true;
    return /timeout exceeded when trying to connect/i.test(err.message || "");
}

if (is_test_run()) require_test_database(process.env.DB_NAME);

const pool = new Pool({
    host:     process.env.DB_HOST,
    port:     Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user:     process.env.DB_USER,
    password: process.env.DB_PASSWORD,

    // In a rush, requests queue for a connection. Waiting up to 15s turns 40
    // big structure pages at once from mostly 503 into all answered; more
    // connections did not help, the queries are CPU-bound. nginx gives up
    // at 30s.
    max: 10,                        // most connections to hold open
    idleTimeoutMillis: 30000,       // close one after 30s unused
    connectionTimeoutMillis: 15000, // give up asking for one after 15s

    statement_timeout: 15000,

    // JIT spent 2.9 s compiling a query that ran in 0.6 s.
    options: "-c jit=off"
});

export async function query(text, values = []) {
    try {
        return await pool.query(text, values);
    } catch (err) {
        if (is_unavailable(err)) throw new DatabaseUnavailable(err);
        throw err;
    }
}

// One held connection: query() may send BEGIN and COMMIT to different sessions.
export async function transaction(work) {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");
        let result = await work((text, values) => client.query(text, values));
        await client.query("COMMIT");
        return result;
    } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

// A download may wait for the slow disk where a page must not: 60 s instead of 15 (18.24).
// nginx waits 130 s on /api/export: up to a minute in the queue, then this.
export function with_download_time(work) {
    return transaction(async (q) => {
        await q("SET LOCAL statement_timeout = '60s'");
        return work(q);
    });
}

export function close() {
    return pool.end();
}
