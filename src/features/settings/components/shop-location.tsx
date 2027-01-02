import { Icon } from "@/shared/components/icon";
import { PLACE_URL, REVIEW_URL, SHOP_ADDRESS } from "../domain/place";
import { RatingStars } from "./rating-stars";

/** The address of the shop, on a map that also opens in Google Maps. */
export function ShopLocation() {
  return (
    <section className="tile location" aria-labelledby="location">
      <h2 id="location">
        <Icon name="pin" />
        Dónde estamos
      </h2>
      <iframe
        title="Mapa del local"
        src={`${PLACE_URL}&hl=es&output=embed`}
        width="600"
        height="350"
        loading="lazy"
      />
      <div>
        <p>
          <strong>Dirección</strong>
          <br />
          {SHOP_ADDRESS}, La Rioja.
        </p>
        <a className="button quiet" href={PLACE_URL} target="_blank" rel="noreferrer">
          <Icon name="pin" />
          Abrir en Google Maps
        </a>
      </div>
    </section>
  );
}

/** Google does not allow to ask for five stars, only from happy customers, or for a prize. */
export function ReviewLink() {
  return (
    <a className="tile tile-link" href={REVIEW_URL} target="_blank" rel="noreferrer">
      <span>
        <RatingStars />
        <small>¿Ya viniste? Calificanos en Google</small>
      </span>
      <Icon name="forward" />
    </a>
  );
}
