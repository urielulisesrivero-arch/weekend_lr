import { describe, expect, it } from "vitest";
import { bookingMissionSchema, missionSchema, requestErrorMessage } from "./mission";

const valid = { name: " Tres turnos ", goal: "3", points: "150", period: "month" };

describe("mission schemas", () => {
  it("reads the text of the form", () => {
    expect(bookingMissionSchema.parse(valid)).toEqual({
      name: "Tres turnos",
      goal: 3,
      points: 150,
      period: "month",
    });
  });

  it.each([
    ["name", " "],
    ["name", "a".repeat(81)],
    ["goal", "0"],
    ["goal", "100"],
    ["goal", "1.5"],
    ["points", "0"],
    ["points", "-10"],
    ["points", "100000"],
    ["period", "year"],
    ["period", ""],
  ])("refuses the %s %j", (field, value) => {
    const { error } = bookingMissionSchema.safeParse({ ...valid, [field]: value });
    expect(error?.issues.map((issue) => issue.path[0])).toEqual([field]);
  });

  it("ignore the bookings of a mission that an admin approves", () => {
    expect(missionSchema.parse({ ...valid, goal: "" })).toEqual({
      name: "Tres turnos",
      points: 150,
      period: "month",
    });
  });
});

it.each([
  ["mission_already_completed", "Ya cumpliste"],
  ["request_not_pending", "ya se había respondido"],
  ["anything else", "Intenta de nuevo"],
])("explains %s", (message, text) => {
  expect(requestErrorMessage({ message })).toContain(text);
});
