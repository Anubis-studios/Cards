export type StoredObject = { key?: string; lastModified?: Date | null };

const UUID_IMAGE_KEY = /^suppliers\/[^/]+\/offers\/[^/]+\/[0-9a-f-]{36}\.(jpg|png|webp)$/i;

export function getReferencedStorageKeys(publicBase: string, photoValues: unknown[]): Set<string> {
  const referenced = new Set<string>();
  const base = new URL(publicBase);
  const basePath = base.pathname.replace(/\/+$/, "");

  for (const value of photoValues) {
    if (typeof value !== "string") continue;
    try {
      const url = new URL(value);
      if (url.origin !== base.origin || url.search || url.hash) continue;
      if (!url.pathname.startsWith(`${basePath}/`)) continue;
      const key = decodeURIComponent(url.pathname.slice(basePath.length + 1));
      if (UUID_IMAGE_KEY.test(key)) referenced.add(key);
    } catch {
      // Ignore malformed or unrelated photo references.
    }
  }
  return referenced;
}

export function findExpiredOrphanedUploads(
  objects: StoredObject[],
  referencedKeys: Set<string>,
  olderThan: Date,
  limit = 100,
): string[] {
  return objects
    .filter((object): object is { key: string; lastModified: Date } =>
      typeof object.key === "string" &&
      object.lastModified instanceof Date &&
      Number.isFinite(object.lastModified.getTime()) &&
      object.lastModified < olderThan &&
      UUID_IMAGE_KEY.test(object.key) &&
      !referencedKeys.has(object.key))
    .slice(0, limit)
    .map((object) => object.key);
}
