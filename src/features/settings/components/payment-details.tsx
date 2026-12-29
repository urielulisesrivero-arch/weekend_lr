import { formatPesos, plainPesos } from "@/features/services/domain/price";
import { CopyButton } from "@/shared/components/copy-button";
import type { ShopSettings } from "../domain/settings";

type Props = {
  settings: ShopSettings;
  /** In cents. Undefined until the customer chooses a service. */
  total?: number;
};

/** What customers need to make their transfer. Shows only what the admin has filled in. */
export function PaymentDetails({ settings, total }: Props) {
  const { transfer_alias, cvu, account_holder, mercado_pago_url } = settings;
  const empty = !transfer_alias && !cvu && !mercado_pago_url;
  return (
    <section aria-labelledby="payment-details-title">
      <h3 id="payment-details-title">Datos para transferir</h3>
      {empty && <p>Todavía no cargamos los datos de pago. Escríbenos antes de transferir.</p>}
      {(!empty || total !== undefined) && (
        <ul className="rows pay-rows">
          {total !== undefined && (
            <li className="total">
              <span>
                <small>Total a transferir</small> <strong>${formatPesos(total)}</strong>
              </span>{" "}
              <span>
                {/* With the key, a new total does not keep saying that it was copied. */}
                <CopyButton key={total} text={plainPesos(total)} label="Copiar total" />
              </span>
            </li>
          )}
          {transfer_alias && (
            <li>
              <span>
                <small>Alias</small> {transfer_alias}
              </span>{" "}
              <span>
                <CopyButton text={transfer_alias} label="Copiar alias" />
              </span>
            </li>
          )}
          {cvu && (
            <li>
              <span>
                <small>CVU</small> {cvu}
              </span>{" "}
              <span>
                <CopyButton text={cvu} label="Copiar CVU" />
              </span>
            </li>
          )}
          {account_holder && (
            <li>
              <span>
                <small>Titular</small> {account_holder}
              </span>
            </li>
          )}
        </ul>
      )}
      {mercado_pago_url && (
        <p>
          {/* A new tab keeps what the customer has already filled in. */}
          <a className="button" href={mercado_pago_url} target="_blank" rel="noreferrer">
            Pagar con Mercado Pago
          </a>{" "}
          Este link solo funciona con Mercado Pago.
        </p>
      )}
    </section>
  );
}
