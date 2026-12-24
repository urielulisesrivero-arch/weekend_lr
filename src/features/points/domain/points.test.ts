import { expect, it } from "vitest";
import { redeemErrorMessage } from "./points";

it.each([
  ["reward_changed", "Ese beneficio cambió"],
  ["not_enough_points", "No te alcanzan los puntos"],
  ["anything else", "No pudimos canjear los puntos"],
])("explains %s", (message, text) => {
  expect(redeemErrorMessage({ message })).toContain(text);
});
