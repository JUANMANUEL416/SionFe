export function parseDianErrores(raw) {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const strings = parsed?.string;
    if (Array.isArray(strings)) return strings.filter(Boolean);
    if (typeof strings === 'string') return [strings];
    if (Array.isArray(parsed)) return parsed.filter(Boolean);
    if (typeof parsed === 'string') return [parsed];
  } catch {
    if (typeof raw === 'string') return [raw];
  }
  return [];
}
