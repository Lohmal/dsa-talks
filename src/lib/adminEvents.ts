import "server-only";
import { db } from "./db";
import { requireAdmin } from "./admin";
import { canCreateIn, roleOf, shownTo } from "./access";
import { editionLabel, listDepartments, listEvents, visibleEvents } from "./editions";
import type { CopySourceOption } from "@/components/admin/NewEventForm";

type EventWithYears = Awaited<ReturnType<typeof listEvents>>[number];

// What the event forms of the panel need (Etkinlikler ve Yıllar, the start page): the events the
// admin sees, the boxes they may open something in, the admins of each box for "Kimler görebilir",
// and what they may copy from (the years they see and every sample).
export async function eventForms() {
  const viewer = await requireAdmin();
  const [visible, all, boxes, users] = await Promise.all([
    visibleEvents(),
    listEvents(),
    listDepartments(),
    db.user.findMany({ select: { id: true, name: true, role: true, departmentIds: true }, orderBy: { name: "asc" } }),
  ]);
  const samples = boxes.find((box) => box.kind === "SAMPLES")?.id;
  const sources = [...visible, ...all.filter((event) => event.departmentId === samples && !visible.some((v) => v.id === event.id))];
  const members = Object.fromEntries(
    boxes.map((box) => [
      box.id,
      users
        .filter((user) => roleOf(user) === "ADMIN" && user.departmentIds.includes(box.id) && user.id !== viewer.id)
        .map(({ id, name }) => ({ id, name })),
    ]),
  );
  const boxName = (id?: string | null) => boxes.find((box) => box.id === id)?.name ?? "Bölümsüz";
  return {
    viewer,
    visible,
    all,
    boxes,
    samples,
    // Samples are added on their own page (/admin/samples), not as events.
    creatable: boxes
      .filter((box) => box.kind !== "SAMPLES" && canCreateIn(viewer, box))
      .map((box) => ({ ...box, dimmed: !shownTo(viewer, { departmentId: box.id }) })),
    sources,
    members,
    boxName,
  };
}

// Copy choices of one event: its single surveys, and for courses also whole multi-survey years.
// Samples are templates: copying one never makes the new event survey-only by itself.
export function copyOptionsOf(event: EventWithYears, group: string, includeWholeYears: boolean, sample = false): CopySourceOption[] {
  const out: CopySourceOption[] = [];
  for (const year of [...new Set(event.editions.map((e) => e.year))]) {
    const inYear = event.editions.filter((e) => e.year === year);
    if (includeWholeYears && inYear.length > 1) {
      out.push({
        value: `year:${event.id}:${year}`,
        label: `${event.name} ${year} · tüm anketler (${inYear.length} anket)`,
        hint: inYear.map((e) => e.label || "Ana anket").join(", "),
        group,
        surveyOnly: !sample && event.surveyOnly === true,
        multiSurvey: true,
      });
    }
    for (const edition of inYear) {
      out.push({ value: edition.id, label: editionLabel({ ...edition, event }), group, surveyOnly: !sample && event.surveyOnly === true });
    }
  }
  return out;
}

// The choices of "Yeni etkinlik": samples first, then every event the admin sees, under its box.
export function newEventCopyOptions(forms: Awaited<ReturnType<typeof eventForms>>): CopySourceOption[] {
  const rank = (event: EventWithYears) =>
    event.departmentId === forms.samples ? -1 : forms.boxes.findIndex((box) => box.id === event.departmentId);
  const sampleFirst = [...forms.sources].filter((event) => event.template === "EVENT").sort((a, b) => rank(a) - rank(b));
  return [
    { value: "", label: "Kopyalama (varsayılan metin ve sorularla başla)" },
    ...sampleFirst.flatMap((event) => {
      const sample = event.departmentId === forms.samples;
      const options = copyOptionsOf(event, forms.boxName(event.departmentId), event.surveyOnly === true, sample);
      // A sample is chosen at first for its kind of box: the course sample (several surveys a
      // year: its "all surveys" option) for a course, the event sample (one survey) for an event.
      // Both samples are survey-only, so that flag cannot tell them apart.
      if (sample && options[0]) options[0] = { ...options[0], defaultFor: options[0].multiSurvey ? "COURSES" : "EVENTS" };
      return options;
    }),
  ];
}
