import { z } from "zod";
import { futureDate } from "./closed-date";
import { checkHours, hoursShape, type Hours } from "./opening-day";

/** A single date with its own hours, which replace the usual ones of that weekday. */
export type SpecialDate = Hours & { special_on: string };

export const specialDateSchema = z
  .object({ special_on: futureDate, ...hoursShape })
  .superRefine((date, context) => checkHours({ ...date, open: true }, context));
