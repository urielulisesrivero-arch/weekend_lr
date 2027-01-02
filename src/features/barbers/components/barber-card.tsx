import { Icon } from "@/shared/components/icon";
import { describeExperience, type Barber } from "../domain/barber";

type Props = {
  barber: Barber;
  thisYear: number;
  /** The next one after the title above the list. */
  heading: "h2" | "h3";
};

/** What everyone reads about a barber. */
export function BarberCard({ barber, thisYear, heading: Heading }: Props) {
  const { name, specialty, hours, since_year, bio, instagram, photo } = barber;
  const experience = describeExperience(since_year, thisYear);
  return (
    <>
      <div className="barber-photo">
        {photo ? (
          // The name is next to it, and the photo says nothing else.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" loading="lazy" />
        ) : (
          <Icon name="user" />
        )}
      </div>
      <div className="barber-facts">
        <Heading>{name}</Heading>
        {specialty && <p>{specialty}</p>}
        {hours && <p>{hours}</p>}
        {experience && (
          <p>
            <small>{experience}</small>
          </p>
        )}
        {instagram && (
          <p>
            <a
              href={`https://www.instagram.com/${instagram}/`}
              target="_blank"
              rel="noreferrer"
              aria-label={`Instagram de ${name}: @${instagram}`}
            >
              <Icon name="instagram" />@{instagram}
            </a>
          </p>
        )}
      </div>
      {bio && <p className="barber-bio">{bio}</p>}
    </>
  );
}
