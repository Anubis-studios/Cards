export function getSafeInternalPath(destination: string | null, origin: string): string | null {
  if (!destination || !destination.startsWith("/") || destination.startsWith("//")) return null;

  try {
    const base = new URL(origin);
    const target = new URL(destination, base);
    if (target.origin !== base.origin) return null;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return null;
  }
}
