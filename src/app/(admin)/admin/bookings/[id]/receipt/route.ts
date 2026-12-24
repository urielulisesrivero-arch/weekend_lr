import { redirect } from "next/navigation";
import { requireAdmin } from "@/features/auth/server/session";
import { createReceiptUrl } from "@/features/payments/server/receipt-url";

/** Creates the link when it is opened, so it still works if the list was loaded long ago. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/admin/bookings/[id]/receipt">,
) {
  await requireAdmin();
  const { id } = await params;
  const url = await createReceiptUrl(id);
  if (!url) return new Response("No encontramos el comprobante.", { status: 404 });
  redirect(url);
}
