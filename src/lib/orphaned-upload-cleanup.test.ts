import { describe, expect, it } from "vitest";
import { findExpiredOrphanedUploads, getReferencedStorageKeys } from "./orphaned-upload-cleanup";

const base = "https://images.example.test/cards";
const old = new Date("2026-01-01T00:00:00.000Z");
const recent = new Date("2026-01-02T00:00:00.000Z");
const referencedKey = "suppliers/s1/offers/o1/123e4567-e89b-12d3-a456-426614174000.jpg";
const orphanKey = "suppliers/s1/offers/o1/123e4567-e89b-12d3-a456-426614174001.webp";

describe("orphaned supplier upload cleanup", () => {
  it("extracts only same-origin, in-bucket, valid supplier image keys", () => {
    const keys = getReferencedStorageKeys(base, [
      `${base}/${referencedKey}`,
      "https://attacker.example.test/" + referencedKey,
      `${base}/internal-smoke/file.txt`,
      42,
    ]);
    expect([...keys]).toEqual([referencedKey]);
  });

  it("selects only old, unreferenced UUID image objects", () => {
    const keys = findExpiredOrphanedUploads([
      { key: referencedKey, lastModified: old },
      { key: orphanKey, lastModified: old },
      { key: "suppliers/s1/offers/o1/not-a-uuid.jpg", lastModified: old },
      { key: "suppliers/s1/offers/o1/123e4567-e89b-12d3-a456-426614174002.png", lastModified: recent },
      { key: orphanKey },
    ], new Set([referencedKey]), new Date("2026-01-01T12:00:00.000Z"));
    expect(keys).toEqual([orphanKey]);
  });

  it("enforces a bounded deletion batch", () => {
    const objects = Array.from({ length: 4 }, (_, index) => ({
      key: `suppliers/s1/offers/o1/123e4567-e89b-12d3-a456-42661417400${index}.jpg`,
      lastModified: old,
    }));
    expect(findExpiredOrphanedUploads(objects, new Set(), new Date("2026-01-02"), 2)).toHaveLength(2);
  });
});
