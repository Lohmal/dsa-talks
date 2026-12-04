// The venue map from İçerik → Bilgiler → "Harita konumu". A search text lets Google guess and can
// land on the wrong place, so the exact forms are accepted too:
//  - coordinates: "36.9914, 35.3308"
//  - a Google Maps link with coordinates (…/@36.99,35.33,17z… or …!3d36.99!4d35.33…)
//  - the "Haritayı yerleştir" (Embed a map) code or its address: shown exactly as Google gives it
// shortcut: short links (maps.app.goo.gl) are searched as text; resolving them needs a server fetch.
export function mapLinks(value: string, locale: string) {
  const text = value.trim();
  const embed = text.match(/https:\/\/www\.google\.com\/maps\/embed\?pb=[^"'\s<>]+/)?.[0].replaceAll("&amp;", "&");
  const point = coordinates(text);
  const target = point ? `${point[0]},${point[1]}` : encodeURIComponent(text);
  return {
    embed: embed ?? `https://maps.google.com/maps?q=${target}&hl=${locale}&z=16&output=embed`,
    directions: `https://www.google.com/maps/dir/?api=1&destination=${target}`,
  };
}

const NUM = String.raw`(-?\d{1,3}(?:\.\d+)?)`;

function coordinates(text: string): [string, string] | null {
  const valid = (lat: string, lng: string): [string, string] | null =>
    Math.abs(+lat) <= 90 && Math.abs(+lng) <= 180 ? [lat, lng] : null;
  let m = text.match(new RegExp(String.raw`^${NUM}\s*,\s*${NUM}$`));
  if (m) return valid(m[1], m[2]);
  m = text.match(new RegExp(String.raw`!3d${NUM}!4d${NUM}`)); // place link: latitude, longitude
  if (m) return valid(m[1], m[2]);
  m = text.match(new RegExp(String.raw`!2d${NUM}!3d${NUM}`)); // embed code: longitude, latitude
  if (m) return valid(m[2], m[1]);
  m = text.match(new RegExp(String.raw`@${NUM},${NUM}`)); // map link: the map's centre
  if (m) return valid(m[1], m[2]);
  return null;
}
