import { formatMoment } from "@/shared/lib/moment";
import { describeAdminChange } from "../domain/change";
import type { SavedAdminChange } from "../server/list-changes";

export function ChangesList({ changes }: { changes: SavedAdminChange[] }) {
  return (
    <ul>
      {changes.map((change) => (
        <li key={change.id} style={{ overflowWrap: "anywhere" }}>
          {formatMoment(change.changed_at)}, {change.admin?.full_name ?? "sin una cuenta de admin"}.{" "}
          {describeAdminChange(change, change.account?.full_name)}
        </li>
      ))}
    </ul>
  );
}
