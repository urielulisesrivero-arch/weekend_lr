import { Icon, type IconName } from "./icon";
import { Link } from "./link";

type Props = {
  label: string;
  items: { href: string; icon: IconName; value: string | number; text: string; urgent?: boolean }[];
};

/** The numbers of the day. Each one opens the page where the admin does something about it. */
export function Summary({ label, items }: Props) {
  return (
    <ul className="summary" aria-label={label}>
      {items.map(({ href, icon, value, text, urgent }) => (
        <li key={href}>
          <Link href={href} className={urgent ? "urgent" : undefined}>
            <Icon name={icon} />
            <strong>{value}</strong> <span>{text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
