// A page that broke in a reader's browser reports itself here, as one line in the server log.
const LIMITS = { message: 200, where: 300, frame: 200 };

// Only the three short fields, as plain text on one line: nothing a reader sends can forge more log lines.
export function client_error_line(body) {
    let field = (key) => typeof body?.[key] === "string"
        ? body[key].replace(/[\x00-\x1f\x7f]+/g, " ").slice(0, LIMITS[key])
        : "";
    let message = field("message");
    if (!message) return null;
    return `client error: ${JSON.stringify({ message, where: field("where"), frame: field("frame") })}`;
}

// At most `per_minute` lines a minute from everybody together, so a loop or a flood cannot fill the log.
export function log_budget(per_minute, now = Date.now) {
    let start = now();
    let used = 0;
    return () => {
        if (now() - start >= 60000) {
            start = now();
            used = 0;
        }
        if (used >= per_minute) return false;
        used++;
        return true;
    };
}
