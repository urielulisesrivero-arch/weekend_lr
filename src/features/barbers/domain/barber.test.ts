import { describe, expect, it } from "vitest";
import { barberSchema, describeExperience } from "./barber";

const YEAR = 2026;
const EMPTY = { name: "Lucas", specialty: "", hours: "", since_year: "", bio: "", instagram: "" };
const parse = (changes: Partial<typeof EMPTY>) =>
  barberSchema(YEAR).safeParse({ ...EMPTY, ...changes });

describe("the data of a barber", () => {
  it("only needs the name", () => {
    expect(parse({ name: " Lucas " }).data).toEqual({
      name: "Lucas",
      specialty: null,
      hours: null,
      since_year: null,
      bio: null,
      instagram: null,
    });
    expect(parse({ name: "  " }).error?.issues[0]?.message).toBe("Escribe el nombre del barbero.");
  });

  it.each([
    ["@Weekend_LR", "weekend_lr"],
    [" weekend.lr ", "weekend.lr"],
    ["https://www.instagram.com/weekend_lr/?hl=es", "weekend_lr"],
    ["instagram.com/weekend_lr", "weekend_lr"],
    ["@", null],
  ])("reads the Instagram %s", (written, saved) => {
    expect(parse({ instagram: written }).data?.instagram).toBe(saved);
  });

  it.each(["Lucas Pérez", "javascript:alert(1)", "a".repeat(31), 'a"b'])(
    "refuses the Instagram %s",
    (instagram) => expect(parse({ instagram }).success).toBe(false),
  );

  it("keeps the days and hours as they were written, up to a limit", () => {
    const hours = "Martes a viernes, de 17:00 a 22:00";
    expect(parse({ hours: ` ${hours} ` }).data?.hours).toBe(hours);
    expect(parse({ hours: "a".repeat(120) }).success).toBe(true);
    expect(parse({ hours: "a".repeat(121) }).error?.issues[0]?.message).toBe(
      "Los días y horarios son demasiado largos. Usa hasta 120 letras.",
    );
  });

  it("refuses a year that cannot be", () => {
    for (const since_year of ["1949", "2027", "20", "hace 5", "2015.5"]) {
      expect(parse({ since_year }).success, since_year).toBe(false);
    }
    expect(parse({ since_year: "2026" }).data?.since_year).toBe(2026);
  });

  it("counts a new line once, as the browser does", () => {
    expect(parse({ bio: `${"a".repeat(598)}\r\nb` }).data?.bio).toHaveLength(600);
    expect(parse({ bio: "a".repeat(601) }).success).toBe(false);
  });
});

it("says the years of experience", () => {
  expect(describeExperience(null, YEAR)).toBe("");
  expect(describeExperience(2026, YEAR)).toBe("Empezó este año");
  expect(describeExperience(2025, YEAR)).toBe("1 año de experiencia");
  expect(describeExperience(2015, YEAR)).toBe("11 años de experiencia");
});
