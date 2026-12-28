import type { SettingsState } from "../server/actions";

type Props = {
  state: SettingsState;
  action: (formData: FormData) => void;
  pending: boolean;
  onBack: () => void;
};

/** Shows what is going to change before saving it. It sends the same values again. */
export function ConfirmChanges({ state, action, pending, onBack }: Props) {
  if (!state.confirm) return null;
  return (
    <form action={action} aria-label="Confirmar los cambios">
      {Object.entries(state.values ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name="accepted" value={state.confirm.token} />
      <div role="alert">
        <p>Vas a cambiar lo que ven los clientes. Revisa que esté bien:</p>
        <ul>
          {state.confirm.changes.map((change) => (
            <li key={change}>{change}</li>
          ))}
        </ul>
      </div>
      <p className="actions">
        <button type="button" onClick={onBack}>
          Volver
        </button>
        <button disabled={pending}>Sí, guardar</button>
      </p>
    </form>
  );
}
