import type { Metadata } from "next";
import PageShell from "@/confdsa/components/ui/PageShell";
import ConferenceSponsors from "@/confdsa/components/sections/ConferenceSponsors";
import { requirePage } from "@/confdsa/server";

export const metadata: Metadata = { title: "Sponsors" };

// The sponsors of a CONFDSA year (published under "Yayındaki sayfalar").
export default async function Page({ params }: PageProps<"/[year]/sponsors">) {
  await requirePage((await params).year, "sponsors");
  return (
    <PageShell titleKey="sponsors">
      <ConferenceSponsors />
    </PageShell>
  );
}
