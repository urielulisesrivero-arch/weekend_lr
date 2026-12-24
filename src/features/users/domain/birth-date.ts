import { z } from "zod";

const today = () => new Date().toISOString().slice(0, 10);

export const birthDateSchema = z.iso
  .date({ error: "Ingresa la fecha de nacimiento.", abort: true })
  .refine((date) => date >= "1900-01-01" && date <= today(), "Revisa la fecha de nacimiento.");
