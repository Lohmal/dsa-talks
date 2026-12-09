import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { listDepartments, visibleEvents } from "@/lib/editions";
import { getQuestionScales, getQuestions } from "@/lib/survey";
import { DEFAULT_SCALE, toFive } from "@/lib/scales";
import { overallAverage, ratingStats, type QuestionStat } from "@/lib/stats";
import { AverageChart, DistributionChart } from "@/components/admin/Charts";
import { Badge, Card, PageHeader } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import CompareFilter from "@/components/admin/CompareFilter";
import TopScroll from "@/components/admin/TopScroll";
import { openOverview } from "@/app/(event)/admin/actions";

export const metadata = { title: "Ders Karşılaştırma" };

// The survey-only events (courses) side by side: overall average and spread of the ratings per
// course, and the average of each rating question in each course (questions matched by their
// Turkish text). One term at a time: each course's current year, or a chosen year.
export default async function CoursesPage({ searchParams }: PageProps<"/admin/courses">) {
  await requireAdmin();
  const params = await searchParams;
  const raw = params.year;
  const list = (value?: string | string[]) => (Array.isArray(value) ? value : value ? [value] : []);
  const chosen = typeof raw === "string" && /^\d{4}$/.test(raw) ? Number(raw) : null;
  // The courses this admin sees: survey-only events of the course boxes (not samples, not
  // survey-only events of the events box).
  const courseBoxes = new Set((await listDepartments()).filter((box) => box.kind === "COURSES").map((box) => box.id));
  const events = (await visibleEvents()).filter((event) => event.surveyOnly && courseBoxes.has(event.departmentId ?? ""));
  const years = [...new Set(events.flatMap((event) => event.editions.map((edition) => edition.year)))].sort((a, b) => b - a);

  // The filter: chosen courses (event ids) and kinds of survey (their label); none chosen = all.
  const kindOf = (edition: { label: string | null }) => edition.label || "Ana anket";
  const inYear = (event: (typeof events)[number]) => event.editions.filter((e) => e.year === (chosen ?? event.currentYear));
  const pickedCourses = list(params.c).filter((id) => events.some((event) => event.id === id));
  const kinds = [...new Set(events.flatMap((event) => inYear(event).map(kindOf)))];
  const pickedKinds = list(params.t).filter((kind) => kinds.includes(kind));
  const query = (year: number | null) =>
    `/admin/courses?${new URLSearchParams([
      ...(year ? [["year", String(year)]] : []),
      ...pickedCourses.map((id) => ["c", id]),
      ...pickedKinds.map((kind) => ["t", kind]),
    ])}`;

  const courses = (
    await Promise.all(
      events.filter((event) => !pickedCourses.length || pickedCourses.includes(event.id)).flatMap((event) => {
        const matched = inYear(event).filter((e) => !pickedKinds.length || pickedKinds.includes(kindOf(e)));
        return matched.map(async (edition) => {
          const [responses, questions, scales] = await Promise.all([
            db.response.findMany({ where: { editionId: edition.id }, select: { answers: true } }),
            getQuestions(edition.id),
            getQuestionScales(edition.id),
          ]);
          const stats = ratingStats(responses, questions, scales);
          const displayName = edition.label ? `${event.name} · ${edition.label}` : event.name;
          return { event, edition, displayName, responses: responses.length, stats, average: overallAverage(stats) };
        });
      }),
    )
  );

  // One bar per course survey: its overall average (other scales put on 1…5) and, for the spread,
  // the answers of its 5-point questions together.
  const perCourse: QuestionStat[] = courses.map((course) => {
    const distribution = [0, 0, 0, 0, 0];
    for (const stat of course.stats) if (stat.points === 5) stat.distribution.forEach((n, i) => (distribution[i] += n));
    return {
      questionId: course.edition.id,
      text: course.displayName,
      average: course.average,
      count: course.stats.reduce((n, stat) => n + stat.count, 0),
      points: 5,
      labels: DEFAULT_SCALE.points.map((p) => p.tr),
      distribution,
    };
  });
  const spread = perCourse.map((course) => ({ ...course, count: course.distribution.reduce((a, b) => a + b, 0) }));

  // Rating questions of all courses, matched by text, in the order they first appear.
  const questionTexts = [...new Set(courses.flatMap((course) => course.stats.map((stat) => stat.text)))];
  const cell = (stats: QuestionStat[], text: string) => stats.find((stat) => stat.text === text);
  const tone = (average: number) =>
    // On 1…5 whatever the scale.
    average >= 4 ? "bg-emerald-50 text-emerald-700" : average >= 3 ? "bg-amber-50 text-amber-700" : "bg-brand/10 text-brand";

  return (
    <>
      <PageHeader
        title="Ders Karşılaştırma"
        description="“Yalnızca anket” olarak açılan derslerin sonuçları yan yana. Bir dersin ayrıntıları için Ayrıntılar’a basın."
      />

      {years.length > 0 && (
        <nav aria-label="Dönem" className="flex flex-wrap gap-2">
          {[null, ...years].map((year) => (
            <Link
              key={year ?? "current"}
              href={query(year)}
              className={`rounded-full px-4 py-2 text-sm font-bold ring-1 transition-colors ${
                year === chosen ? "bg-ink text-white ring-ink" : "bg-white text-ink ring-line hover:ring-ink/30"
              }`}
            >
              {year ?? "Güncel dönem"}
            </Link>
          ))}
        </nav>
      )}

      {events.length > 0 && (
        <CompareFilter
          // Drawn anew for each choice, so the ticks follow the address.
          key={`${chosen}:${pickedCourses.join(",")}:${pickedKinds.join(",")}`}
          year={chosen}
          courses={events.map((event) => ({ value: event.id, label: event.name }))}
          kinds={kinds.map((kind) => ({ value: kind, label: kind }))}
          pickedCourses={pickedCourses}
          pickedKinds={pickedKinds}
        />
      )}

      {courses.length === 0 ? (
        <Card>
          <div className="flex items-start gap-3 text-sm text-muted">
            <BarChart3 className="size-5 shrink-0 text-brand" />
            <p>
              {events.length === 0
                ? "Henüz ders anketi yok. Etkinlikler ve Yıllar sayfasında “Yalnızca anket” işaretleyerek bir ders oluşturun."
                : "Bu seçimde ders anketi yok."}
            </p>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid gap-6 xl:grid-cols-2">
            <Card
              title="Ders bazında ortalama"
              description="Her dersin bütün puanlı sorularının 5 üzerinden ortalaması (başka ölçekteki sorular 5’e çevrilir)"
            >
              <AverageChart stats={perCourse} unit="puan" />
            </Card>
            <Card title="Puan dağılımı" description="Her derste 5’li ölçekteki sorulara verilen puanların oranı">
              <DistributionChart stats={spread} unit="puan" />
            </Card>
          </div>

          <Card title="Dersler" padded={false}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface text-xs font-bold uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-6 py-3">Ders</th>
                    <th className="px-4 py-3 text-center">Yanıt</th>
                    <th className="px-4 py-3 text-center">Ortalama</th>
                    <th className="px-6 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {courses.map((course) => (
                    <tr key={course.edition.id}>
                      <td className="px-6 py-3.5">
                        <span className="font-bold text-ink">{course.displayName}</span>{" "}
                        <span className="text-muted">{course.edition.year}</span>
                        <span className="ml-2 inline-flex gap-1.5 align-middle">
                          {course.edition.anonymous && <Badge>Anonim</Badge>}
                          {course.edition.isOpen && <Badge tone="green">Açık</Badge>}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center font-semibold text-ink">{course.responses}</td>
                      <td className="px-4 py-3.5 text-center font-extrabold text-ink">
                        {course.average === null ? "–" : course.average.toFixed(2)}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <ActionForm action={openOverview}>
                          <input type="hidden" name="id" value={course.edition.id} />
                          <SubmitButton tone="outline" size="sm">
                            Ayrıntılar
                          </SubmitButton>
                        </ActionForm>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {questionTexts.length > 0 && (
            <Card
              title="Soru bazında karşılaştırma"
              description="Her puanlı sorunun derslerdeki ortalaması, kendi ölçeği üzerinden. Aynı metinli sorular eşleştirilir; o soru dersin anketinde yoksa “–”."
              padded={false}
            >
              <TopScroll>
                <table className="w-full text-left text-sm">
                  <thead className="bg-surface text-xs font-bold uppercase tracking-wider text-muted">
                    <tr>
                      <th className="min-w-64 px-6 py-3">Soru</th>
                      {courses.map((course) => (
                        <th key={course.edition.id} className="whitespace-nowrap px-4 py-3 text-center">
                          {course.displayName}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {questionTexts.map((text) => (
                      <tr key={text}>
                        <td className="px-6 py-3 text-ink">{text}</td>
                        {courses.map((course) => {
                          const stat = cell(course.stats, text);
                          return (
                            <td key={course.edition.id} className="px-4 py-3 text-center">
                              {stat?.average != null ? (
                                <span
                                  title={`${stat.count} yanıt`}
                                  className={`inline-block min-w-12 rounded-lg px-2 py-1 font-bold ${tone(toFive(stat.average, stat.points))}`}
                                >
                                  {stat.average.toFixed(2)}
                                  {stat.points !== 5 && <span className="font-medium opacity-70"> / {stat.points}</span>}
                                </span>
                              ) : (
                                <span className="text-muted">–</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TopScroll>
            </Card>
          )}
        </>
      )}
    </>
  );
}
