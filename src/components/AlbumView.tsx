"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, Play, X } from "lucide-react";
import { albumItems, videoSource, type Album, type AlbumItem } from "@/lib/album";

export type AlbumLabels = {
  photo: string;
  photos: string;
  video: string;
  videos: string;
  empty: string;
  close: string;
  previous: string;
  next: string;
  play: string;
  download: string;
};

type Locale = "tr" | "en";
const pick = (pair: { tr: string; en: string } | undefined, locale: Locale) =>
  pair?.[locale] || pair?.[locale === "tr" ? "en" : "tr"] || "";
const shown = (item: AlbumItem) => Boolean(item.image || videoSource(item.video));
const isVideo = (item: AlbumItem) => Boolean(videoSource(item.video));

// The album page of a year: a dark page with the cover, the counts, a tab per section and the
// photos and videos of each section; a click opens them large (arrow keys, Esc). Used by both
// site templates.
export default function AlbumView({
  album,
  locale,
  labels,
  name,
  year,
  dateRange,
}: {
  album: Album;
  locale: Locale;
  labels: AlbumLabels;
  name: string;
  year: string;
  dateRange: string;
}) {
  const sections = album.sections
    .map((section, index) => ({ ...section, id: `album-${index + 1}`, items: section.items.filter(shown) }))
    .filter((section) => section.items.length);
  const all = sections.flatMap((section) => section.items);
  const [open, setOpen] = useState<number | null>(null);
  const videos = all.filter(isVideo).length;
  const photos = all.length - videos;
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const counts = (items: AlbumItem[]) => {
    const v = items.filter(isVideo).length;
    return [items.length - v && count(items.length - v, labels.photo, labels.photos), v && count(v, labels.video, labels.videos)]
      .filter(Boolean)
      .join(" · ");
  };
  const cover = album.cover || albumItems(album).find((item) => item.image)?.image || "";

  return (
    <div className="bg-[#0b0d12] text-white">
      <section className="relative isolate flex min-h-[26rem] items-end overflow-hidden sm:min-h-[34rem]">
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element -- an uploaded photo
          <img src={cover} alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-70" />
        )}
        <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-[#0b0d12] via-[#0b0d12]/60 to-black/20" />
        <div className="mx-auto w-full max-w-7xl px-4 pb-10 pt-24 sm:px-6 lg:px-8">
          {dateRange && (
            <p className="inline-block rounded-full bg-brand px-4 py-1.5 text-xs font-extrabold uppercase tracking-[0.2em]">
              {dateRange}
            </p>
          )}
          <h1 className="mt-4 text-5xl font-black tracking-[-0.04em] sm:text-7xl">
            {name} <span className="text-brand">{year}</span>
          </h1>
          {pick(album.intro, locale) && (
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-white/80">{pick(album.intro, locale)}</p>
          )}
          {all.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-2 text-sm font-bold">
              {photos > 0 && <li className="rounded-full bg-white/10 px-4 py-1.5">{count(photos, labels.photo, labels.photos)}</li>}
              {videos > 0 && <li className="rounded-full bg-white/10 px-4 py-1.5">{count(videos, labels.video, labels.videos)}</li>}
            </ul>
          )}
        </div>
      </section>

      {sections.length > 1 && (
        <nav aria-label={name} className="border-b border-white/10">
          <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
            {sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="block whitespace-nowrap border-b-2 border-transparent px-4 py-4 text-sm font-bold text-white/70 transition-colors hover:border-brand hover:text-white"
                >
                  {pick(section.title, locale)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div className="mx-auto max-w-7xl space-y-16 px-4 py-12 sm:px-6 lg:px-8">
        {sections.length === 0 && (
          <p className="rounded-2xl border border-dashed border-white/20 px-6 py-16 text-center text-white/60">{labels.empty}</p>
        )}
        {sections.map((section) => {
          const offset = all.indexOf(section.items[0]);
          return (
            <section key={section.id} id={section.id} className="scroll-mt-28">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h2 className="text-3xl font-black tracking-[-0.03em]">{pick(section.title, locale)}</h2>
                <p className="text-sm text-white/55">
                  {[pick(section.date, locale), counts(section.items)].filter(Boolean).join(" · ")}
                </p>
              </div>
              <ul className="mt-6 columns-2 gap-3 md:columns-3">
                {section.items.map((item, index) => {
                  const video = videoSource(item.video);
                  const preview = item.image || (video?.kind === "embed" ? video.thumbnail : null);
                  const caption = pick(item.caption, locale);
                  return (
                    <li key={index} className="mb-3 break-inside-avoid">
                      <button
                        type="button"
                        onClick={() => setOpen(offset + index)}
                        aria-label={caption || (video ? labels.play : `${index + 1}`)}
                        className={`group relative block w-full overflow-hidden rounded-xl bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                          video || !preview ? "aspect-video" : ""
                        }`}
                      >
                        {preview && (
                          // eslint-disable-next-line @next/next/no-img-element -- uploaded files and video previews
                          <img
                            src={preview}
                            alt=""
                            loading="lazy"
                            className={`w-full transition-transform duration-500 group-hover:scale-[1.03] ${video ? "size-full object-cover" : "h-auto"}`}
                          />
                        )}
                        {!preview && video?.kind === "file" && (
                          // The first frame of an uploaded video without its own cover photo.
                          <video src={`${video.src}#t=0.5`} preload="metadata" muted playsInline className="size-full object-cover" />
                        )}
                        {video && (
                          <span className="absolute inset-0 grid place-items-center bg-black/30">
                            <span className="grid size-14 place-items-center rounded-full bg-white/90 text-brand shadow-lg">
                              <Play className="ml-1 size-6 fill-current" />
                            </span>
                          </span>
                        )}
                        {caption && (
                          <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent px-3 pb-2.5 pt-8 text-left text-sm font-semibold opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                            {caption}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      {open !== null && <Lightbox items={all} index={open} setIndex={setOpen} locale={locale} labels={labels} />}
    </div>
  );
}

function Lightbox({
  items,
  index,
  setIndex,
  locale,
  labels,
}: {
  items: AlbumItem[];
  index: number;
  setIndex: (index: number | null) => void;
  locale: Locale;
  labels: AlbumLabels;
}) {
  const item = items[index];
  const video = videoSource(item.video);
  const caption = pick(item.caption, locale);
  const go = useCallback((step: number) => setIndex((index + step + items.length) % items.length), [index, items.length, setIndex]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIndex(null);
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [go, setIndex]);

  const close = (event: React.MouseEvent) => event.target === event.currentTarget && setIndex(null);
  const button = "grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/25";
  const arrows = (className: string) =>
    items.length > 1 && (
      <>
        <button type="button" onClick={() => go(-1)} aria-label={labels.previous} className={`${button} ${className}`}>
          <ChevronLeft className="size-6" />
        </button>
        <button type="button" onClick={() => go(1)} aria-label={labels.next} className={`${button} ${className} order-last`}>
          <ChevronRight className="size-6" />
        </button>
      </>
    );

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={caption || `${index + 1} / ${items.length}`} onClick={close} className="fixed inset-0 z-100 flex flex-col bg-black/95 p-3 sm:p-6">
      <div className="flex items-center justify-between text-sm font-semibold text-white/80">
        <span>
          {index + 1} / {items.length}
        </span>
        <button type="button" autoFocus onClick={() => setIndex(null)} aria-label={labels.close} className={button}>
          <X className="size-5" />
        </button>
      </div>
      <div onClick={close} className="flex min-h-0 flex-1 items-center justify-center gap-3 py-3">
        {arrows("hidden sm:grid")}
        {video?.kind === "file" ? (
          <video
            key={video.src}
            src={video.src}
            poster={item.image || undefined}
            controls
            autoPlay
            playsInline
            className="max-h-full w-full max-w-5xl rounded-xl bg-black"
          />
        ) : video ? (
          <iframe
            key={video.embed}
            src={video.embed}
            title={caption || labels.play}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            className="aspect-video max-h-full w-full max-w-5xl rounded-xl bg-black"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- an uploaded photo at full size
          <img src={item.image} alt={caption} className="max-h-full min-w-0 max-w-full rounded-xl object-contain" />
        )}
      </div>
      <div className="flex items-center justify-between gap-3">
        {arrows("sm:hidden")}
        <p className="min-w-0 flex-1 text-center text-white">
          {caption}
          {video?.kind === "file" && (
            <a
              href={`${video.src}?download`}
              className="ml-3 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-3 py-1 text-sm font-semibold hover:bg-white/25"
            >
              <Download className="size-4" />
              {labels.download}
            </a>
          )}
        </p>
      </div>
    </div>,
    document.body,
  );
}
