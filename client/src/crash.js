// What the server log gets when a page breaks: one short line, no more.
export const CRASH_LIMITS = { message: 200, where: 300, frame: 200 };

export function crashReport(error, where) {
  const message = error instanceof Error ? `${error.name}: ${error.message}`
    : error?.statusText ?? String(error);
  const frame = error instanceof Error ? (error.stack ?? "").split("\n").find((l) => l.trim().startsWith("at ")) ?? "" : "";
  return {
    message: message.slice(0, CRASH_LIMITS.message),
    where: where.slice(0, CRASH_LIMITS.where),
    frame: frame.trim().slice(0, CRASH_LIMITS.frame),
  };
}
