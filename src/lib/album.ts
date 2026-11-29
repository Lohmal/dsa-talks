// The photo and video album of a year (İçerik → Albüm): a cover, an intro and sections (e.g. one
// per day), each with its photos and videos. Photos and videos are uploaded to the server's disk
// (/uploads/..., lib/uploads.ts); a video can also be a YouTube or Vimeo link.
type Pair = { tr: string; en: string };

export type AlbumItem = { image: string; video: string; caption: Pair };
export type AlbumSection = { title: Pair; date: Pair; items: AlbumItem[] };
// published: shown in the event's menu (CONFDSA publishes it under "Yayındaki sayfalar").
export type Album = { published?: boolean; cover: string; intro: Pair; sections: AlbumSection[] };

export const emptyAlbumItem = (): AlbumItem => ({ image: "", video: "", caption: { tr: "", en: "" } });
export const emptyAlbumSection = (): AlbumSection => ({ title: { tr: "", en: "" }, date: { tr: "", en: "" }, items: [] });

// A new year's album: unpublished, with sections for two days and the videos.
export const albumDefaults = (conference: boolean): Album => ({
  ...(conference ? {} : { published: false }),
  cover: "",
  intro: { tr: "", en: "" },
  sections: [
    { title: { tr: "1. Gün", en: "Day 1" }, date: { tr: "", en: "" }, items: [] },
    { title: { tr: "2. Gün", en: "Day 2" }, date: { tr: "", en: "" }, items: [] },
    { title: { tr: "Videolar", en: "Videos" }, date: { tr: "", en: "" }, items: [] },
  ],
});

export const albumItems = (album: Album) => album.sections.flatMap((section) => section.items);
export const hasAlbumItems = (album: Album) => albumItems(album).some((item) => item.image || videoSource(item.video));

export type VideoSource = { kind: "file"; src: string } | { kind: "embed"; embed: string; thumbnail: string | null };

// How to play a video: an uploaded file, or the player (and for YouTube a preview image) of a
// YouTube or Vimeo link; null if not supported.
export function videoSource(url: string): VideoSource | null {
  if (/^\/uploads\/videos\/[0-9a-f]{32}\.(mp4|m4v|mov|webm)$/.test(url)) return { kind: "file", src: url };
  const youtube = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (youtube) {
    return {
      kind: "embed",
      embed: `https://www.youtube-nocookie.com/embed/${youtube[1]}?autoplay=1&rel=0`,
      thumbnail: `https://i.ytimg.com/vi/${youtube[1]}/hqdefault.jpg`,
    };
  }
  const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) return { kind: "embed", embed: `https://player.vimeo.com/video/${vimeo[1]}?autoplay=1&dnt=1`, thumbnail: null };
  return null;
}
