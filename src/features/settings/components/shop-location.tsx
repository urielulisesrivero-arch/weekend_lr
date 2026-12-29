import { Icon } from "@/shared/components/icon";
import { PLACE_URL, REVIEW_URL, SHOP_ADDRESS } from "../domain/place";
import { RatingStars } from "./rating-stars";

/** The address of the shop, on a map that also opens in Google Maps. */
export function ShopLocation() {
  return (
    <section aria-labelledby="location">
      <h2 id="location">Dónde estamos</h2>
      <p>{SHOP_ADDRESS}, La Rioja.</p>
      <iframe
        title="Mapa del local"
        src={`${PLACE_URL}&hl=es&output=embed`}
        width="600"
        height="350"
        loading="lazy"
        style={{ border: 0, maxWidth: "100%" }}
      />
      <p>
        <a className="button quiet" href={PLACE_URL} target="_blank" rel="noreferrer">
          <Icon name="pin" />
          Abrir en Google Maps
        </a>
      </p>
      {/* Google does not allow to ask for five stars, only from happy customers, or for a prize. */}
      <a className="card rating" href={REVIEW_URL} target="_blank" rel="noreferrer">
        <RatingStars />
        ¿Ya viniste? Califícanos en Google
      </a>
    </section>
  );
}
