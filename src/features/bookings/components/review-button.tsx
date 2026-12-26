"use client";

import { ConfirmButton } from "@/shared/components/confirm-button";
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
    return <ConfirmButton {...{ label, name, warning, action, disabled }}>{fields}</ConfirmButton>;
  }
  return (
    <form action={action}>
      {fields}
      <button disabled={disabled} aria-label={name}>
        {label}
      </button>
    </form>
  );
}
