import { eventPreviewImage } from "@/lib/eventPreviewImage";

// GET /etkinlikler/<event>/<year>/og: the link preview image of one year of the event.
export async function GET(_: Request, { params }: RouteContext<"/etkinlikler/[event]/[year]/og">) {
  const { event, year } = await params;
  return eventPreviewImage(event, year);
}
