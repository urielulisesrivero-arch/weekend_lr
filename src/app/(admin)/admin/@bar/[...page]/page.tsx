import Form from "next/form";
import { getProfile, lacksSecondStep } from "@/features/auth/server/session";
import { shopToday } from "@/features/schedule/domain/closed-date";
import { hoursOn } from "@/features/schedule/domain/open-dates";
import { describeShiftsInSentence, formatLongDay } from "@/features/schedule/domain/opening-day";
import { getSchedule } from "@/features/schedule/server/schedule";
import { parseSearch, SEARCH_MAX_LENGTH } from "@/features/users/domain/search";
import { Icon } from "@/shared/components/icon";
import { Link } from "@/shared/components/link";

/** The top of the panel. Being a page, it reads the day again every time that the admin moves. */
export default async function PanelBar({ searchParams }: PageProps<"/admin/[...page]">) {
  const profile = await getProfile();
  // The page itself sends away whoever is not an admin.
  if (profile?.role !== "admin" || lacksSecondStep(profile)) return null;
  const [params, { days, closedDates, specialDates }] = await Promise.all([
    searchParams,
    getSchedule(),
  ]);
  const today = shopToday();
  const hours = hoursOn(today, days, closedDates, specialDates);
  const [name = ""] = profile.full_name.split(" ");
  const search = parseSearch(params.search);
  return (
    <div className="panel-bar">
      <p>
        <strong>Panel de admin</strong> <span>{formatLongDay(today)}</span>{" "}
        <span>{hours ? `Abierto ${describeShiftsInSentence(hours)}` : "Hoy está cerrado"}</span>
      </p>
      {/* The key empties the input when the admin leaves the results. */}
      <Form key={search} action="/admin/users" role="search" aria-label="Clientes">
        <Icon name="search" />
        <input
          type="search"
          name="search"
          aria-label="Encontrar un cliente"
          placeholder="Encontrar un cliente"
          maxLength={SEARCH_MAX_LENGTH}
          defaultValue={search}
        />
      </Form>
      <div>
        <Link href="/">
          <Icon name="store" />
          <span>Ver el sitio</span>
        </Link>
        <Link href="/profile">
          <span className="initial" aria-hidden>
            {name.slice(0, 1).toUpperCase()}
          </span>
          <span>Hola, {name}</span>
        </Link>
      </div>
    </div>
  );
}
