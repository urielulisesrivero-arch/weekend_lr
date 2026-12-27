import { Field } from "@/shared/components/field";
import { Link } from "@/shared/components/link";
import { FIRST_DAY, presetPeriods, type Period } from "../domain/period";

export function PeriodPicker({ period, today }: { period: Period; today: string }) {
  return (
    <>
      <nav aria-label="Períodos">
        {presetPeriods(today).map(({ label, from, to }) => (
          <span key={label}>
            <Link
              href={`/admin/statistics?from=${from}&to=${to}`}
              aria-current={from === period.from && to === period.to ? "page" : undefined}
            >
              {label}
            </Link>{" "}
          </span>
        ))}
      </nav>
      {/* The key shows the new dates after choosing another period. */}
      <form key={`${period.from}-${period.to}`} aria-label="Elegir otro período">
        <div className="fields">
          <Field
            label="Desde"
            name="from"
            type="date"
            required
            min={FIRST_DAY}
            defaultValue={period.from}
          />
          <Field
            label="Hasta"
            name="to"
            type="date"
            required
            min={FIRST_DAY}
            defaultValue={period.to}
          />
        </div>
        <button>Ver período</button>
      </form>
    </>
  );
}
