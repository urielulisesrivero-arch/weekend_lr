type Props = { value: number; max: number; teeth: number };

/**
 * Progress as the comb of the logo: each tooth is a part of the way. The text next to it says the
 * same, so screen readers skip it.
 */
export function Comb({ value, max, teeth }: Props) {
  const lit = Math.floor((value / max) * teeth);
  return (
    <span className="comb" aria-hidden>
      {Array.from({ length: teeth }, (_, index) => (
        <i key={index} data-lit={index < lit || undefined} />
      ))}
    </span>
  );
}
