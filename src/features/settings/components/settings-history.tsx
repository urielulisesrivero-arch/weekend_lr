import { describeChange } from "../domain/changes";
import { CHANGES_SHOWN, type SavedChange } from "../server/changes";

const moment = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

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
              {moment.format(new Date(change.changed_at))},{" "}
              {change.admin?.full_name ?? "sin una cuenta de admin"}. {describeChange(change)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
