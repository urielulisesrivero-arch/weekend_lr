import { formatMoment } from "@/shared/lib/moment";
import { describeChange } from "../domain/changes";
import { CHANGES_SHOWN, type SavedChange } from "../server/changes";

export function SettingsHistory({ changes }: { changes: SavedChange[] }) {
  return (
    <section aria-labelledby="settings-history-title">
      <h2 id="settings-history-title">Cambios anteriores</h2>
      {changes.length === 0 && <p>Todavía no hay cambios.</p>}
      {changes.length === CHANGES_SHOWN && <p>Se ven los últimos {CHANGES_SHOWN}.</p>}
      {changes.length > 0 && (
        <ul>
          {changes.map((change) => (
            <li key={change.id} style={{ overflowWrap: "anywhere" }}>
              {formatMoment(change.changed_at)},{" "}
              {change.admin?.full_name ?? "sin una cuenta de admin"}. {describeChange(change)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
