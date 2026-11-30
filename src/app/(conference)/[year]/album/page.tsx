import type { Metadata } from "next";
import PageShell from "@/confdsa/components/ui/PageShell";
import ConferenceAlbum from "@/confdsa/components/sections/ConferenceAlbum";
import { requirePage } from "@/confdsa/server";

export const metadata: Metadata = { title: "Album" };

// The photo and video album of a CONFDSA year (published under "Yayındaki sayfalar").
export default async function Page({ params }: PageProps<"/[year]/album">) {
  await requirePage((await params).year, "album");
  return (
    <PageShell titleKey="album">
      <ConferenceAlbum />
    </PageShell>
  );
}
