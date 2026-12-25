import type { FormState } from "@/shared/lib/form-state";

/** The result of a button in a long list. Put it before the list, and it stays in view. */
export function ResultMessage({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p role={state.success ? "status" : "alert"} style={{ position: "sticky", top: 0, zIndex: 1 }}>
      {state.message}
    </p>
  );
}
