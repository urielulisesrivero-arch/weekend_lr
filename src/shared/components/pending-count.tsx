/** How many things of a menu link wait for an answer. */
export function PendingCount({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="count">
      {count}
      <span className="visually-hidden"> sin responder</span>
    </span>
  );
}
