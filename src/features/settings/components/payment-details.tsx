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
      <h2 id="payment-details-title">Datos para transferir</h2>
      {empty && <p>Todavía no cargamos los datos de pago. Escríbenos antes de transferir.</p>}
      {(!empty || total !== undefined) && (
        <ul className="rows">
          {total !== undefined && (
            <li>
              <strong>Total a transferir: ${formatPesos(total)}</strong>{" "}
              <span>
                {/* With the key, a new total does not keep saying that it was copied. */}
                <CopyButton key={total} text={plainPesos(total)} label="Copiar total" />
              </span>
            </li>
          )}
          {transfer_alias && (
            <li>
              <span>Alias: {transfer_alias}</span>{" "}
              <span>
                <CopyButton text={transfer_alias} label="Copiar alias" />
              </span>
            </li>
          )}
          {cvu && (
            <li>
              <span>CVU: {cvu}</span>{" "}
              <span>
                <CopyButton text={cvu} label="Copiar CVU" />
              </span>
            </li>
          )}
          {account_holder && <li>Titular: {account_holder}</li>}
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
