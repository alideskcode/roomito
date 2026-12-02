function redactSensitiveText(value: string): string {
  return value
    .replace(/\bpostgres(?:ql)?:\/\/[^\s"'<>]+/gi, "[redacted database URL]")
    .replace(/\b(https?:\/\/)[^\s/@:]+:[^\s/@]+@/gi, "$1[redacted]@")
    .replace(/\bBearer\s+[^\s"'<>]+/gi, "Bearer [redacted]")
    .replace(/([?&](?:token|password|secret|api[_-]?key)=)[^&\s"'<>]+/gi, "$1[redacted]")
    .replace(/\b(password|secret|token|api[_-]?key)(\s*[:=]\s*)(["']?)[^\s,;"']+/gi, "$1$2[redacted]");
}

export function logRuntimeError(context: string, error: unknown): void {
  const record =
    typeof error === "object" && error !== null
      ? (error as { name?: unknown; message?: unknown; code?: unknown; stack?: unknown })
      : undefined;
  const message =
    error instanceof Error
      ? error.message
      : typeof record?.message === "string"
        ? record.message
        : String(error);
  const code = record?.code;
  const stack = error instanceof Error ? error.stack : record?.stack;

  console.error(context, {
    name: error instanceof Error && error.name ? error.name : "UnknownError",
    message: redactSensitiveText(message),
    code: code === undefined ? undefined : redactSensitiveText(String(code)),
    stack: typeof stack === "string" ? redactSensitiveText(stack) : undefined,
  });
}
