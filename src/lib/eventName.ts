// The event name in two colours, like "DSATalks" on the poster: "DSA" + "Talks", otherwise the
// first word + the rest (with its leading space). Used by the site's wordmark, the hero, the
// e-mails, the QR poster and the link preview image.
export function splitName(name: string): [string, string] {
  if (name.startsWith("DSA")) return ["DSA", name.slice(3)];
  const space = name.indexOf(" ");
  return space < 0 ? [name, ""] : [name.slice(0, space), name.slice(space)];
}
