import type { ShopSettings } from "../domain/settings";

/** Where customers send their transfers. Shows only what the admin has filled in. */
export function PaymentDetails({ settings }: { settings: ShopSettings }) {
  const { transfer_alias, cvu, account_holder, mercado_pago_url } = settings;
  if (!transfer_alias && !cvu && !mercado_pago_url) return null;
  return (
    <section aria-labelledby="payment-details-title">
      <h2 id="payment-details-title">Datos para transferir</h2>
      <ul>
        {transfer_alias && <li>Alias: {transfer_alias}</li>}
        {cvu && <li>CVU: {cvu}</li>}
        {account_holder && <li>Titular: {account_holder}</li>}
      </ul>
      {mercado_pago_url && <a href={mercado_pago_url}>Pagar con Mercado Pago</a>}
    </section>
  );
}
