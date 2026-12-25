import { describe, expect, it } from "vitest";
import { missionSchema } from "./mission";

const valid = { name: " Tres turnos ", goal: "3", points: "150", period: "month" };

describe("missionSchema", () => {
  it("reads the text of the form", () => {
    expect(missionSchema.parse(valid)).toEqual({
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
    const { error } = missionSchema.safeParse({ ...valid, [field]: value });
    expect(error?.issues.map((issue) => issue.path[0])).toEqual([field]);
  });
});
