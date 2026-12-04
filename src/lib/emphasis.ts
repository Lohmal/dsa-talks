// The big headline of an event page: words written between asterisks ("Verinin *karara*") are
// shown in the dark box. Splits a line into plain and boxed parts, in order.
export function emphasisParts(text: string): { text: string; boxed: boolean }[] {
  return text
    .split(/\*([^*]+)\*/)
    .map((part, index) => ({ text: part, boxed: index % 2 === 1 }))
    .filter((part) => part.text);
}
