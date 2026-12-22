export type FormState = {
  message?: string;
  success?: boolean;
  errors?: Record<string, string[] | undefined>;
  /** Submitted values, so a failed form keeps what the person typed. */
  values?: Record<string, string>;
};

/** Reads the named text fields. Anything that is missing becomes an empty string. */
export function readFields<Name extends string>(formData: FormData, names: readonly Name[]) {
  return Object.fromEntries(
    names.map((name) => {
      const value = formData.get(name);
      return [name, typeof value === "string" ? value : ""];
    }),
  ) as Record<Name, string>;
}
