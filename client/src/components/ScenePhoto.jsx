// Real photographs of things rather than cities (client/public/photos, 960×640
// WebP): used in page banners, the landing-page steps and the survival guide.
//
// All are under the Unsplash License (unsplash.com/license): free to use, credit
// optional. We credit anyway, on each photo and in the footer. No recognisable
// faces, on purpose: a stranger next to our copy would read as a testimonial.
// To add one: check its page says "Unsplash License" (not Unsplash+), drop the
// file in, and add a row here. `id` is the last part of the photo's page URL.
export const SCENES = {
  desk: { alt: "A laptop and an open notebook on a wooden desk", author: "Nick Morrison", id: "FHnnjk1Yj7Y" },
  "world-map": { alt: "A world map marked with coloured pins", author: "Andrew Stutesman", id: "l68Z6eF2peA" },
  "coffee-chat": { alt: "Two people talking over coffee", author: "Priscilla Du Preez", id: "g86airJZ4Gs" },
  "plane-wing": { alt: "A plane wing above the clouds at sunset", author: "Hieu", id: "0AaiCdQlH_w" },
  "passport-stamps": { alt: "An open passport full of entry stamps", author: "Global Residence Index", id: "LPdaW746WAw" },
  "university-library": { alt: "A grand university library building under a blue sky", author: "Zoshua Colah", id: "MNo9JLRSgDw" },
  office: { alt: "An open-plan office with rows of desks", author: "Petr", id: "Ugnm0F4e00U" },
  graduation: { alt: "Graduates throwing their caps in the air at sunset", author: "Pang Yuhao", id: "_kd5cxwZOK4" },
  mosque: { alt: "A white mosque with domes and minarets", author: "Marcel L.", id: "n6s3sjWnab0" },
  biryani: { alt: "A bowl of chicken biryani", author: "Mario Raj", id: "ysmeQt1dzcw" },
  hospital: { alt: "The entrance of a brick hospital building", author: "National Cancer Institute", id: "1c8sj2IO2I4" },
  tram: { alt: "A cable car on a city street in the evening", author: "Patrick Robert Doyle", id: "2POWJYKXM5Q" },
};

export default function ScenePhoto({ name, className = "", imgClassName = "", children }) {
  const photo = SCENES[name];
  if (!photo) return null;
  return (
    <span className={`relative block overflow-hidden ${className}`}>
      <img src={`/photos/${name}.webp`} alt={photo.alt} width="960" height="640" loading="lazy" decoding="async"
        className={`absolute inset-0 h-full w-full object-cover ${imgClassName}`} />
      {children}
      <a href={`https://unsplash.com/photos/${photo.id}`} target="_blank" rel="noreferrer"
        className="absolute bottom-1.5 right-1.5 max-w-[calc(100%-0.75rem)] truncate rounded bg-black/55 px-1.5 py-0.5 text-[8px] leading-tight text-white hover:bg-black/80">
        Photo: {photo.author} / Unsplash
      </a>
    </span>
  );
}
