import { notFound } from "next/navigation";
import EventFrame from "@/components/EventFrame";
import EventAlbum from "@/components/EventAlbum";
import { eventMetadata, loadEventYear } from "@/lib/eventPages";

const route = { title: "Albüm – Album", path: "album" };

export async function generateMetadata({ params }: PageProps<"/etkinlikler/[event]/[year]/album">) {
  const p = await params;
  return eventMetadata(p.event, p.year, route);
}

// The photo and video album of one year of an event; only once it is published (İçerik → Albüm).
export default async function AlbumPage({ params }: PageProps<"/etkinlikler/[event]/[year]/album">) {
  const { event, year } = await params;
  const { content, base } = await loadEventYear(event, year);
  if (!content.album.published) notFound();
  return (
    <EventFrame content={content} base={base}>
      <EventAlbum />
    </EventFrame>
  );
}
