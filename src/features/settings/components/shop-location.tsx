const PLACE_URL = "https://www.google.com/maps?cid=12978566814233638943";

/** The address of the shop, on a map that also opens in Google Maps. */
export function ShopLocation() {
  return (
    <section aria-labelledby="location">
      <h2 id="location">Dónde estamos</h2>
      <p>Oncativo 2417, esquina Paso de la Patria, La Rioja.</p>
      <iframe
        title="Mapa del local"
        src={`${PLACE_URL}&hl=es&output=embed`}
        width="600"
        height="350"
        loading="lazy"
        style={{ border: 0, maxWidth: "100%" }}
      />
      <p>
        <a href={PLACE_URL} target="_blank" rel="noreferrer">
          Abrir en Google Maps
        </a>
      </p>
    </section>
  );
}
