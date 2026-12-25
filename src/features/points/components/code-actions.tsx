"use client";

import { useActionState } from "react";
import { CODE_CHANGES, type CodeChange } from "../domain/code";
import { changeCode } from "../server/actions";
import type { CodeDetails } from "../server/points";

/** Stays on the page after a change, to show the result when the buttons are gone. */
export function CodeActions({ code, status, points }: CodeDetails) {
  const [state, action, pending] = useActionState(changeCode, {});
  return (
    <>
      {status === "active" &&
        (Object.keys(CODE_CHANGES) as CodeChange[]).map((change) => (
          <form key={change} action={() => action({ code, points, change })}>
            <p>{CODE_CHANGES[change].warning}</p>
            <button disabled={pending}>{CODE_CHANGES[change].label}</button>
          </form>
        ))}
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </>
  );
}
