import { describe, expect, it } from "vitest";
import { detectImageMime } from "./image-validation";

describe("uploaded image signature validation", () => {
  it("recognizes JPEG by its file signature", () => {
    expect(detectImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
  });

  it("recognizes PNG by its complete eight-byte signature", () => {
    expect(detectImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
  });

  it("recognizes WebP by RIFF and WEBP markers", () => {
    expect(detectImageMime(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe("image/webp");
  });

  it("rejects unsupported and truncated signatures", () => {
    expect(detectImageMime(new Uint8Array([0xff, 0xd8]))).toBeNull();
    expect(detectImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(detectImageMime(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBeNull();
    expect(detectImageMime(new Uint8Array())).toBeNull();
  });
});
