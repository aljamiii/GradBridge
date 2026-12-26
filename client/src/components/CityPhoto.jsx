// Real photographs of the destinations we cover (client/public/photos, 960×640
// WebP). Places only, on purpose: a stranger's face next to our copy would read
// as a testimonial.
//
// Every photo is CC0 (no credit required) except the two with a `credit`, whose
// CC BY-SA licence needs one. The credit shows on the photo and in the footer.
// To add a photo: drop the file in, add a row here, and record its source.
import { SCENES } from "./ScenePhoto";
import { cx } from "./ui";

const PHOTOS = {
  // rawpixel.com/image/5970218
  Toronto: { file: "toronto", alt: "Toronto skyline and the CN Tower at sunset" },
  // rawpixel.com/image/6076903
  Vancouver: { file: "vancouver", alt: "Boats in a Vancouver marina below glass towers" },
  // rawpixel.com/image/5904247
  London: { file: "london", alt: "Tower Bridge in London on a clear day" },
  Manchester: {
    file: "manchester", alt: "Manchester Central Library",
    credit: {
      author: "marsupium photography", licence: "CC BY-SA 2.0",
      source: "https://commons.wikimedia.org/wiki/File:2016_Manchester_(29573729432).jpg",
      licenceUrl: "https://creativecommons.org/licenses/by-sa/2.0",
    },
  },
  // rawpixel.com/image/5911812
  Berlin: { file: "berlin", alt: "The Brandenburg Gate in Berlin lit up at dusk" },
  // rawpixel.com/image/6047558
  Munich: { file: "munich", alt: "The New Town Hall in Munich" },
  // rawpixel.com/image/6081635
  Melbourne: { file: "melbourne", alt: "Melbourne skyline reflected in the Yarra River" },
  // rawpixel.com/image/4021153
  Sydney: { file: "sydney", alt: "Sydney Opera House on the harbour" },
  // rawpixel.com/image/5917392
  "New York": { file: "new-york", alt: "Manhattan skyline with the Empire State Building" },
  // rawpixel.com/image/6043452
  "Kuala Lumpur": { file: "kuala-lumpur", alt: "The Petronas Towers in Kuala Lumpur at night" },
  Stockholm: {
    file: "stockholm", alt: "Riddarholmen and its church across the water in Stockholm",
    credit: {
      author: "Mike Peel (mikepeel.net)", licence: "CC BY-SA 4.0",
      source: "https://commons.wikimedia.org/wiki/File:At_Stockholm_2019_042.jpg",
      licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  // commons.wikimedia.org/wiki/File:Black_Hawk_approaching_Akasaka_Press_Center_heliport.jpg
  Tokyo: { file: "tokyo", alt: "Tokyo skyline under a blue sky" },
  // wordpress.org/photos/photo/8296aa9641
  Amsterdam: { file: "amsterdam", alt: "Canal houses in Amsterdam at sunset" },
};

const CITY_FOR_COUNTRY = {
  Canada: "Toronto",
  "United States": "New York",
  "United Kingdom": "London",
  Germany: "Berlin",
  Australia: "Sydney",
  Malaysia: "Kuala Lumpur",
  Japan: "Tokyo",
  Sweden: "Stockholm",
  Netherlands: "Amsterdam",
};

// Pass a city, or a country to get its best-known city. Renders nothing when
// there is no photo, so callers never need to check. `children` sit on top.
export default function CityPhoto({ city, country, className, children }) {
  const photo = PHOTOS[city ?? CITY_FOR_COUNTRY[country]];
  if (!photo) return null;
  return (
    <span className={cx("relative block overflow-hidden bg-brand-100", className)}>
      <img src={`/photos/${photo.file}.webp`} alt={photo.alt} width="960" height="640" loading="lazy" decoding="async"
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
      {children}
      {photo.credit && (
        <span className="absolute right-1.5 top-1.5 whitespace-nowrap rounded bg-black/55 px-1.5 py-0.5 text-[8px] leading-tight text-white">
          © {photo.credit.author} · {photo.credit.licence}
        </span>
      )}
    </span>
  );
}

// The landing-page grid.
const DESTINATIONS = Object.entries(CITY_FOR_COUNTRY).map(([country, city]) => ({ country, city }));

export function DestinationGrid() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {DESTINATIONS.map((d, i) => (
        <CityPhoto key={d.city} city={d.city}
          className={cx("group h-40 rounded-2xl shadow-[var(--shadow-card)] sm:h-52",
            // The first tile is a feature tile; this also makes nine tiles fill the grid.
            i === 0 && "col-span-2 lg:row-span-2 lg:h-auto")}>
          <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
          <span className="absolute inset-x-0 bottom-0 p-4">
            <span className={cx("block font-bold text-white", i === 0 ? "text-xl" : "text-base")}>{d.country}</span>
            <span className="block text-xs text-white/85">{d.city}</span>
          </span>
        </CityPhoto>
      ))}
    </div>
  );
}

export function PhotoCredits() {
  return (
    <p className="mt-2">
      Photos (cropped and resized):{" "}
      {Object.entries(PHOTOS).filter(([, p]) => p.credit).map(([city, { credit }]) => (
        <span key={city}>
          <a href={credit.source} target="_blank" rel="noreferrer" className="underline hover:text-white">{city}</a>
          {" by "}{credit.author},{" "}
          <a href={credit.licenceUrl} target="_blank" rel="noreferrer" className="underline hover:text-white">{credit.licence}</a>
          {"; "}
        </span>
      ))}
      other cities CC0 via rawpixel, Wikimedia Commons and WordPress Photos. Also from Unsplash, under the{" "}
      <a href="https://unsplash.com/license" target="_blank" rel="noreferrer" className="underline hover:text-white">Unsplash License</a>
      {": "}
      {Object.entries(SCENES).map(([name, { author, id }], i) => (
        <span key={id}>
          {i > 0 && ", "}
          <a href={`https://unsplash.com/photos/${id}`} target="_blank" rel="noreferrer" className="underline hover:text-white">
            {name.replace("-", " ")}
          </a>
          {" by "}{author}
        </span>
      ))}
      .
    </p>
  );
}
