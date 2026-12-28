"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CAPTCHA_FIELD } from "../domain/captcha";

type Turnstile = {
  render(box: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
};

const SiteKey = createContext<string | undefined>(undefined);

/** The key comes from the server, so each site has its own without building it again. */
export function CaptchaProvider({ siteKey, children }: { siteKey?: string; children: ReactNode }) {
  return <SiteKey value={siteKey}>{children}</SiteKey>;
}

let script: Promise<Turnstile> | undefined;

function loadTurnstile() {
  script ??= new Promise<Turnstile>((resolve, reject) => {
    const element = document.createElement("script");
    element.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    element.onload = () => resolve((window as unknown as { turnstile: Turnstile }).turnstile);
    element.onerror = () => {
      script = undefined;
      element.remove();
      reject(new Error("Could not load Turnstile"));
    };
    document.head.append(element);
  });
  return script;
}

type Result = { attempt: object; token: string };

/**
 * Checks that a person sends a form, with Cloudflare Turnstile. It is almost always invisible. Put
 * `field` in the form, and keep the button off until it is `ready`. Each answer works only once, so
 * a new `attempt`, which is the state of the form, asks for another.
 */
export function useCaptcha(attempt: object) {
  const siteKey = useContext(SiteKey);
  const box = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<Result>();

  useEffect(() => {
    if (!siteKey) return;
    let widget: (() => void) | undefined;
    let isOver = false;
    const finish = (token: string) => {
      if (!isOver) setResult({ attempt, token });
    };
    loadTurnstile().then(
      (turnstile) => {
        if (isOver || !box.current) return;
        const id = turnstile.render(box.current, {
          sitekey: siteKey,
          language: "es",
          theme: document.documentElement.dataset.theme ?? "auto",
          size: "flexible",
          appearance: "interaction-only",
          "response-field": false,
          callback: finish,
          // It asks for another one by itself.
          "expired-callback": () => setResult(undefined),
          // It tries again by itself, and this message goes away if it works.
          "error-callback": () => {
            finish("");
            return true;
          },
        });
        widget = () => turnstile.remove(id);
      },
      () => finish(""),
    );
    return () => {
      isOver = true;
      widget?.();
    };
  }, [siteKey, attempt]);

  const current = result?.attempt === attempt ? result : undefined;
  return {
    ready: !siteKey || Boolean(current?.token),
    field: siteKey && (
      <>
        <input type="hidden" name={CAPTCHA_FIELD} value={current?.token ?? ""} />
        <div ref={box} />
        {!current && <p role="status">Comprobando que eres una persona…</p>}
        {current?.token === "" && (
          <p role="alert">
            No pudimos comprobar que eres una persona. Revisa tu conexión y recarga la página. Si
            usas un bloqueador de anuncios, desactívalo aquí.
          </p>
        )}
      </>
    ),
  };
}
