import { notFound } from "next/navigation";
import EventFrame from "@/components/EventFrame";
import EventAlbum from "@/components/EventAlbum";
import { eventMetadata, loadEventYear } from "@/lib/eventPages";

const route = { title: "Albüm – Album", path: "album" };

export async function generateMetadata({ params }: PageProps<"/etkinlikler/[event]/album">) {
  const p = await params;
  return eventMetadata(p.event, undefined, route);
}

// The photo and video album of an event's current year; only once it is published (İçerik → Albüm).
export default async function AlbumPage({ params }: PageProps<"/etkinlikler/[event]/album">) {
  const { event } = await params;
  const { content, base } = await loadEventYear(event);
  if (!content.album.published) notFound();
  return (
    <EventFrame content={content} base={base}>
      <EventAlbum />
    </EventFrame>
  );
}
