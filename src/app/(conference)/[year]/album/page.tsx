import type { Metadata } from "next";
import ConferenceAlbum from "@/confdsa/components/sections/ConferenceAlbum";
import { requirePage } from "@/confdsa/server";

export const metadata: Metadata = { title: "Album" };

// The photo and video album of a CONFDSA year (published under "Yayındaki sayfalar").
export default async function Page({ params }: PageProps<"/[year]/album">) {
  await requirePage((await params).year, "album");
  return <ConferenceAlbum />;
}
