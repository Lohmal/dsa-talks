// Rating scales: the built-in 5-point agreement scale (used where a section has none) and the
// helpers that read any scale. Points run from the lowest (value 1) up; the survey shows them
// highest first. Shared by the panel, the survey page and the results.

export type Bilingual = { tr: string; en: string };
export type Scale = { id: string; name: string; hint: Bilingual; points: Bilingual[] };

export const MIN_POINTS = 2;
export const MAX_POINTS = 10;

export const DEFAULT_SCALE_ID = "default";
export const DEFAULT_SCALE: Scale = {
  id: DEFAULT_SCALE_ID,
  name: "5'li katılım",
  hint: { tr: "Her ifade için bir seçenek işaretleyin.", en: "Mark one option for each statement." },
  points: [
    { tr: "Kesinlikle katılmıyorum", en: "Strongly disagree" },
    { tr: "Katılmıyorum", en: "Disagree" },
    { tr: "Ne katılıyorum ne katılmıyorum", en: "Neither agree nor disagree" },
    { tr: "Katılıyorum", en: "Agree" },
    { tr: "Kesinlikle katılıyorum", en: "Strongly agree" },
  ],
};

// A stored scale as plain data.
export const toScale = (row: { id: string; name: string; hintTr: string; hintEn: string; points: Bilingual[] }): Scale => ({
  id: row.id,
  name: row.name,
  hint: { tr: row.hintTr, en: row.hintEn },
  points: row.points.map(({ tr, en }) => ({ tr, en })),
});

// The scale a section uses: its own, or the built-in one.
export const scaleById = (scales: Scale[], id: string | null | undefined) => scales.find((s) => s.id === id) ?? DEFAULT_SCALE;

// An answer on an N-point scale put on 1…5, so averages of different scales can be put together.
export const toFive = (rating: number, points: number) => (points > 1 ? 1 + ((rating - 1) * 4) / (points - 1) : rating);

// The values of a scale, highest first, as the survey shows them.
export const valuesOf = (points: number) => Array.from({ length: points }, (_, i) => points - i);
