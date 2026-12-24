import type { ComponentProps } from "react";

type Props = ComponentProps<"input"> & { label: string; name: string; errors?: string[] };

export function Field({ label, name, id = name, errors, ...input }: Props) {
  const errorId = `${id}-error`;
  return (
    <p>
      <label htmlFor={id}>{label}</label>
      <br />
      <input
        id={id}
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
