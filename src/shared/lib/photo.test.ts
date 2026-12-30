import { expect, it } from "vitest";
import { checkPhotoFile, fitPhoto, isPreparedPhoto } from "./photo";

const LIMITS = { maxWidth: 1152, maxHeight: 1728, maxBytes: 800 * 1024 };

it("explains why a file cannot be the photo", () => {
  expect(checkPhotoFile({ type: "image/jpeg", size: 20 * 1024 * 1024 })).toBeNull();
  expect(checkPhotoFile({ type: "application/pdf", size: 10 })).toContain("no es una imagen");
  expect(checkPhotoFile({ type: "image/png", size: 20 * 1024 * 1024 + 1 })).toContain("20 MB");
});

it.each([
  [
    { width: 4000, height: 3000 },
    { width: 1152, height: 864 },
  ],
  [
    { width: 1000, height: 4000 },
    { width: 432, height: 1728 },
  ],
  [
    { width: 300, height: 200 },
    { width: 300, height: 200 },
  ],
  [
    { width: 90000, height: 1 },
    { width: 1152, height: 1 },
  ],
])("makes %j fit without changing its shape", (size, expected) => {
  expect(fitPhoto(size, LIMITS)).toEqual(expected);
});

it("accepts only a JPEG that is not heavy", async () => {
  const jpeg = [0xff, 0xd8, 0xff, 0xe0];
  const file = (bytes: number[], size = bytes.length) => {
    const content = new Uint8Array(size);
    content.set(bytes);
    // The type can be wrong, so it does not count.
    return new Blob([content], { type: "image/jpeg" });
  };
  expect(await isPreparedPhoto(file(jpeg), LIMITS)).toBe(true);
  expect(await isPreparedPhoto(file(jpeg, LIMITS.maxBytes), LIMITS)).toBe(true);
  expect(await isPreparedPhoto(file(jpeg, LIMITS.maxBytes + 1), LIMITS)).toBe(false);
  expect(await isPreparedPhoto(file([0x3c, 0x68, 0x74]), LIMITS)).toBe(false);
  expect(await isPreparedPhoto(new Blob(), LIMITS)).toBe(false);
});
