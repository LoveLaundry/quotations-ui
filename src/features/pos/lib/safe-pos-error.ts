export function safePosError(error: unknown, fallback: string): string {
 if (!error) return fallback
 const message = error instanceof Error ? error.message : String(error)
 if (!message) return fallback
 if (/mongodb(?:\+srv)?|mysql(?::|:\/\/)|postgres(?:ql)?(?::\/\/)?|password|passwd|token|secret|api[_-]?key|authorization|bearer\s/i.test(message)) return fallback
 if (/\n\s*at\s|stack trace/i.test(message)) return fallback
 return message.slice(0, 240)
}
