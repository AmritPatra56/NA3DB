// The NApair data rules in db/napair_rules.sql, read and run.
import { readFileSync } from "node:fs";

export function read_rules(text = readFileSync(new URL("./napair_rules.sql", import.meta.url), "utf8")) {
    return text.split(/^-- rule: /m).slice(1).map((part) => {
        let [head, ...body] = part.split("\n");
        let [name, kind, says] = head.split("|").map((s) => s.trim());
        let sql = body.filter((l) => !l.startsWith("--")).join("\n").trim().replace(/;$/, "");
        return { name, kind, says, sql };
    });
}

// Every rule's count of offending rows and the first few, in one read-only transaction.
export async function run_rules(transaction, rules = read_rules()) {
    return transaction(async (q) => {
        await q("SET TRANSACTION READ ONLY");
        await q("SET LOCAL statement_timeout = '5min'");
        let out = [];
        for (const r of rules) {
            let started = Date.now();
            let res = await q(`SELECT count(*)::int n, (array_agg(row_to_json(x)))[1:3] examples FROM (${r.sql}) x`);
            out.push({ ...r, count: res.rows[0].n, examples: res.rows[0].examples ?? [], ms: Date.now() - started });
        }
        return out;
    });
}
