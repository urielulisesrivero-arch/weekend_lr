import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<"input"> & {
  label: string;
  name: string;
  errors?: string[];
  /** Shown to the right of the input. */
  beside?: ReactNode;
};

export function Field({ label, name, id = name, errors, beside, ...rest }: Props) {
  const errorId = `${id}-error`;
  const input = (
    <input
      id={id}
      name={name}
      aria-invalid={errors ? true : undefined}
      aria-describedby={errors ? errorId : undefined}
      {...rest}
    />
  );
  return (
    <p>
      <label htmlFor={id}>{label}</label>
      <br />
      {beside ? (
        <span className="with-button">
          {input}
          {beside}
        </span>
      ) : (
        input
      )}
      {errors && (
        <span id={errorId} role="alert">
          {errors[0]}
        </span>
      )}
    </p>
  );
}
