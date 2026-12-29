"use client";

import { ConfirmButton } from "@/shared/components/confirm-button";
import { Icon } from "@/shared/components/icon";
import { REVIEW_ACTIONS, type ReviewStatus } from "../domain/review";
import { RejectionReason } from "./rejection-reason";

type Props = {
  bookingId: string;
  status: ReviewStatus;
  /** Names the booking, for example "el turno de Ana del Jueves 24/12/2026". */
  title: string;
  paidWithBalance: boolean;
  action: (formData: FormData) => void;
  disabled: boolean;
};

const ICONS = {
  confirmed: "check",
  rejected: "close",
  cancelled: "calendar",
  no_show: "absent",
} as const;

/** Changes the status of a booking. Asks first when the change has a warning. */
export function ReviewButton({
  bookingId,
  status,
  title,
  paidWithBalance,
  action,
  disabled,
}: Props) {
  const { label, warning } = REVIEW_ACTIONS[status];
  const name = `${label}: ${title}`;
  const fields = (
    <>
      <input type="hidden" name="id" value={bookingId} />
      <input type="hidden" name="status" value={status} />
      {status === "rejected" && <RejectionReason withList={!paidWithBalance} />}
    </>
  );
  if (warning) {
    return (
      <ConfirmButton
        {...{ label, name, warning, action, disabled }}
        icon={ICONS[status]}
        tone={status === "rejected" ? "danger" : undefined}
      >
        {fields}
      </ConfirmButton>
    );
  }
  return (
    <form action={action}>
      {fields}
      <button disabled={disabled} aria-label={name}>
        <Icon name={ICONS[status]} />
        {label}
      </button>
    </form>
  );
}
