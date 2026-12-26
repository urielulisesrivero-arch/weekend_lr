"use client";

import { useId, useState } from "react";
import { MAX_REASON_LENGTH, OTHER_REASON, REJECTION_REASONS } from "../domain/rejection";

/** Asks why a booking is rejected. The list is about transfers, so it can be left out. */
export function RejectionReason({ withList }: { withList: boolean }) {
  const id = useId();
  const [reason, setReason] = useState(withList ? "" : OTHER_REASON);
  const [written, setWritten] = useState("");
  return (
    <>
      {withList && (
        <fieldset>
          <legend>Motivo que va a leer el cliente</legend>
          {[...REJECTION_REASONS, OTHER_REASON].map((value) => (
            <label key={value} className="option">
              <input
                type="radio"
                name="reason"
                value={value}
                required
                // React resets the form after sending it. This keeps the choice if it failed.
                defaultChecked={reason === value}
                onChange={() => setReason(value)}
              />
              {value === OTHER_REASON ? "Otro motivo" : value}
            </label>
          ))}
        </fieldset>
      )}
      {reason === OTHER_REASON && (
        <p>
          <label htmlFor={id}>
            {withList ? "Escribe el motivo" : "Motivo que va a leer el cliente"}
          </label>
          <textarea
            id={id}
            name="other_reason"
            rows={3}
            maxLength={MAX_REASON_LENGTH}
            required
            value={written}
            onChange={(event) => setWritten(event.target.value)}
          />
        </p>
      )}
    </>
  );
}
