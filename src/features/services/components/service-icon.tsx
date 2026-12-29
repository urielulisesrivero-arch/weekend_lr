import { Icon } from "@/shared/components/icon";

/** The admin writes the names of the services, so any name that says neither gets the scissors. */
export function ServiceIcon({ name }: { name: string }) {
  const beard = /barba/i.test(name);
  const cut = /corte/i.test(name) || !beard;
  return (
    <span className="service-icon">
      {cut && <Icon name="scissors" />}
      {beard && <Icon name="razor" />}
    </span>
  );
}
