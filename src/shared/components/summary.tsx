import { Icon, type IconName } from "./icon";
import { Link } from "./link";

type Item = {
  href: string;
  icon: IconName;
  value: string | number;
  text: string;
  urgent?: boolean;
};

/** A number that could not be read is null or false, and it is left out. */
type Props = { label: string; items: (Item | null | false)[] };

/** The numbers of the day. Each one opens the page where the admin does something about it. */
export function Summary({ label, items }: Props) {
  return (
    <ul className="summary" aria-label={label}>
      {items
        .filter((item) => !!item)
        .map(({ href, icon, value, text, urgent }) => (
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
