import { eventPreviewImage } from "@/lib/eventPreviewImage";

// GET /etkinlikler/<event>/og: the link preview image of the event's current year.
export async function GET(_: Request, { params }: RouteContext<"/etkinlikler/[event]/og">) {
  return eventPreviewImage((await params).event);
}
