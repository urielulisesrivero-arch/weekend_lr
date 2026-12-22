import type { ComponentProps } from "react";

type Props = ComponentProps<"input"> & { label: string; name: string; errors?: string[] };

export function Field({ label, name, errors, ...input }: Props) {
  const errorId = `${name}-error`;
  return (
    <p>
      <label htmlFor={name}>{label}</label>
      <br />
      <input
        id={name}
        name={name}
        aria-invalid={errors ? true : undefined}
        aria-describedby={errors ? errorId : undefined}
        {...input}
      />
      {errors && (
        <span id={errorId} role="alert">
          {errors[0]}
        </span>
      )}
    </p>
  );
}
