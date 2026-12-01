import test from "node:test";
import assert from "node:assert";
import { client_error_line, log_budget } from "./client_error.js";

test("a report becomes one line with only the three fields", () => {
    let line = client_error_line({ message: "URIError: URI malformed", where: "/structure/1B23#%", frame: "at x", extra: "dropped" });
    assert.equal(line, 'client error: {"message":"URIError: URI malformed","where":"/structure/1B23#%","frame":"at x"}');
});

test("line breaks and long text cannot forge or flood the log", () => {
    let line = client_error_line({ message: "a\nclient error: fake\r\n" + "x".repeat(999), where: 5 });
    assert.doesNotMatch(line, /[\r\n]/);
    assert.equal(JSON.parse(line.slice("client error: ".length)).message.length, 200);
    assert.equal(JSON.parse(line.slice("client error: ".length)).where, "");
});

test("no message, no line", () => {
    assert.equal(client_error_line({}), null);
    assert.equal(client_error_line(null), null);
    assert.equal(client_error_line({ message: 42 }), null);
});

test("the log budget refills each minute", () => {
    let t = 0;
    let ok = log_budget(2, () => t);
    assert.deepEqual([ok(), ok(), ok()], [true, true, false]);
    t = 60000;
    assert.equal(ok(), true);
});
