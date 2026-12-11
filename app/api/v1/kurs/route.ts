import { ambilKurs } from "@/lib/eksternal/kurs";
import { problemResponse } from "@/lib/api-problem";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const instance = url.pathname;

  const kurs = await ambilKurs();
  if (!kurs) {
    return problemResponse({
      type: "https://shiinalab.local/problems/service-unavailable",
      title: "Service Unavailable",
      status: 503,
      detail:
        "Layanan kurs mata uang belum dapat dihubungi. Coba lagi beberapa saat.",
      instance,
    });
  }

  return Response.json(kurs, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
