"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Field } from "./field";
import { Icon } from "./icon";

/** A password that the person can show while they write it. Sending the form hides it again. */
export function PasswordField(props: Omit<ComponentProps<typeof Field>, "type" | "beside">) {
  const button = useRef<HTMLButtonElement>(null);
  // Undefined until the first change, so a screen reader says nothing when the page opens.
  const [visible, setVisible] = useState<boolean>();

  useEffect(() => {
    const form = button.current?.form;
    const hide = () => setVisible((current) => (current ? false : current));
    form?.addEventListener("submit", hide);
    return () => form?.removeEventListener("submit", hide);
  }, []);

  return (
    <Field
      {...props}
      type={visible ? "text" : "password"}
      // While it is text, the browser must not correct it or send it to a spelling service.
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      beside={
        <>
          <button ref={button} type="button" onClick={() => setVisible(!visible)}>
            <Icon name={visible ? "eyeOff" : "eye"} />
            <span className="visually-hidden">{visible ? "Ocultar" : "Mostrar"} la contraseña</span>
          </button>
          <span aria-live="polite" className="visually-hidden">
            {visible !== undefined &&
              (visible ? "La contraseña está visible." : "La contraseña está oculta.")}
          </span>
        </>
      }
    />
  );
}
