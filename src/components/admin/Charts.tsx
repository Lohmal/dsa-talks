"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

// Result charts as plain rows: the name on top (wrapping on phones, never cut), the bar under it,
// the number on the right. Hovering or tapping a piece shows its exact numbers (title).
// points: the size of the question's scale; labels: the names of its points from 1 up;
// distribution[i]: how many gave i + 1.
type Stat = {
  questionId: string;
  text: string;
  average: number | null;
  count: number;
  points: number;
  labels: string[];
  distribution: number[];
};

// The highest point in navy through the lowest in red, whatever the size of the scale: the five
// colours of the 5-point scale, blended in between for other sizes.
const STOPS = ["#d7182a", "#f08a95", "#b9c1d6", "#4a64a8", "#13224b"];
const mix = (a: string, b: string, t: number) =>
  `#${[1, 3, 5]
    .map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t))
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("")}`;
function colorOf(value: number, points: number) {
  const at = points > 1 ? ((value - 1) / (points - 1)) * (STOPS.length - 1) : STOPS.length - 1;
  const low = Math.floor(at);
  const color = low >= STOPS.length - 1 ? STOPS[STOPS.length - 1] : mix(STOPS[low], STOPS[low + 1], at - low);
  // Light middle colours get dark text.
  return { color, text: Math.abs(at - 2) < 1.2 ? "#13224b" : "#fff" };
}
const pointsOf = (stat: Stat) =>
  Array.from({ length: stat.points }, (_, i) => stat.points - i).map((value) => ({
    value,
    label: stat.labels[value - 1] ?? String(value),
    ...colorOf(value, stat.points),
  }));

const EASE = [0.22, 1, 0.36, 1] as const;

// A bar that grows from the left when the page opens (not when motion is reduced).
function Grow({
  share,
  className,
  style,
  title,
  children,
}: {
  share: number;
  className: string;
  style?: React.CSSProperties;
  title?: string;
  children?: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      title={title}
      className={className}
      style={{ ...style, width: `${share}%`, transformOrigin: "left" }}
      initial={reduce ? false : { scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: 0.7, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

function Row({ index, name, side, children }: { index?: number; name: string; side: React.ReactNode; children: React.ReactNode }) {
  return (
    <li>
      <div className="mb-1.5 flex items-start justify-between gap-4">
        <p className="min-w-0 text-sm font-semibold text-ink">
          {index !== undefined && <span className="mr-1.5 text-muted">{index}.</span>}
          {name}
        </p>
        <p className="shrink-0 text-sm text-muted">{side}</p>
      </div>
      {children}
    </li>
  );
}

// Long lists (many questions or courses) show their first rows and open the rest on request.
const FIRST = 8;
function Rows({ children }: { children: React.ReactNode[] }) {
  const [all, setAll] = useState(false);
  const hidden = children.length - FIRST;
  return (
    <>
      <ul className="space-y-5">{all || hidden <= 0 ? children : children.slice(0, FIRST)}</ul>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          aria-expanded={all}
          className="mt-5 inline-flex min-h-10 items-center gap-1.5 text-sm font-bold text-brand hover:underline"
        >
          <ChevronDown className={`size-4 transition-transform duration-200 ${all ? "rotate-180" : ""}`} />
          {all ? "Daha az göster" : `Tümünü göster (${hidden} daha)`}
        </button>
      )}
    </>
  );
}

const Track = ({ children }: { children?: React.ReactNode }) => (
  <div className="flex h-3 overflow-hidden rounded-full bg-surface ring-1 ring-line">{children}</div>
);

// unit: what `count` counts ("yanıt" per question; "puan" when a row adds up several questions).
export function AverageChart({ stats, unit = "yanıt" }: { stats: Stat[]; unit?: string }) {
  return (
    <Rows>
      {stats.map((stat, index) => (
        <Row
          key={stat.questionId}
          index={index + 1}
          name={stat.text}
          side={
            stat.average === null ? (
              "Yanıt yok"
            ) : (
              <>
                <span className="text-base font-extrabold text-ink">{stat.average.toFixed(2)}</span> / {stat.points}
                <span className="block text-right text-xs">
                  {stat.count} {unit}
                </span>
              </>
            )
          }
        >
          <Track>
            {stat.average !== null && (
              <Grow
                share={(stat.average / stat.points) * 100}
                className="rounded-full bg-brand"
                title={`${stat.average.toFixed(2)} / ${stat.points} · ${stat.count} ${unit}`}
              />
            )}
          </Track>
        </Row>
      ))}
    </Rows>
  );
}

// The colour key is shown once when every row has the same scale; otherwise each piece names its point.
export function DistributionChart({ stats, unit = "yanıt" }: { stats: Stat[]; unit?: string }) {
  const shared = stats.every((stat) => stat.points === stats[0]?.points && stat.labels.join() === stats[0]?.labels.join());
  return (
    <div className="space-y-5">
      {shared && stats[0] && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted" aria-label="Renkler">
          {pointsOf(stats[0]).map(({ value, label, color }) => (
            <li key={value} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: color }} />
              {value} · {label}
            </li>
          ))}
        </ul>
      )}
      <Rows>
        {stats.map((stat, index) => (
          <Row key={stat.questionId} index={index + 1} name={stat.text} side={`${stat.count} ${unit}`}>
            <div className="flex h-6 overflow-hidden rounded-lg bg-surface ring-1 ring-line">
              {stat.count > 0 &&
                pointsOf(stat).map(({ value, label, color, text }) => {
                  const people = stat.distribution[value - 1] ?? 0;
                  if (!people) return null;
                  const share = (people / stat.count) * 100;
                  return (
                    <Grow
                      key={value}
                      share={share}
                      className="grid place-items-center text-[11px] font-bold"
                      style={{ background: color, color: text }}
                      title={`${value} · ${label}: %${Math.round(share)} (${people} kişi)`}
                    >
                      {share >= 10 && `%${Math.round(share)}`}
                    </Grow>
                  );
                })}
            </div>
          </Row>
        ))}
      </Rows>
    </div>
  );
}

type Choice = { respondents: number; options: { label: string; count: number }[] };

// Topic preferences: how many people ticked each option, most picked first.
export function ChoiceChart({ stat }: { stat: Choice }) {
  return (
    <Rows>
      {stat.options.map((option) => {
        const share = stat.respondents ? Math.round((option.count / stat.respondents) * 100) : 0;
        return (
          <Row
            key={option.label}
            name={option.label}
            side={
              <>
                <span className="text-base font-extrabold text-ink">{option.count}</span> kişi · %{share}
              </>
            }
          >
            <Track>{option.count > 0 && <Grow share={share} className="rounded-full bg-ink" title={`${option.count} kişi (%${share})`} />}</Track>
          </Row>
        );
      })}
    </Rows>
  );
}
