import { z } from "zod";

/** The token in the link of each email. */
export const unsubscribeTokenSchema = z.guid();
