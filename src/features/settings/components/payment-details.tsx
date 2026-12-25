import { CopyButton } from "@/shared/components/copy-button";
import type { ShopSettings } from "../domain/settings";

/** Where customers send their transfers. Shows only what the admin has filled in. */
export function PaymentDetails({ settings }: { settings: ShopSettings }) {
  const { transfer_alias, cvu, account_holder, mercado_pago_url } = settings;
  const empty = !transfer_alias && !cvu && !mercado_pago_url;
  return (
    <section aria-labelledby="payment-details-title">
      <h2 id="payment-details-title">Datos para transferir</h2>
      {empty && <p>Todavía no cargamos los datos de pago. Escríbenos antes de transferir.</p>}
      {!empty && (
        <ul className="rows">
          {transfer_alias && (
            <li>
              <span>Alias: {transfer_alias}</span>{" "}
              <span>
                <CopyButton text={transfer_alias} label="Copiar alias" />
              </span>
            </li>
          )}
          {cvu && <li>CVU: {cvu}</li>}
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
