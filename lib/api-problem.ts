import { NextResponse } from "next/server";
import type { z } from "zod";
import { skemaIdPositif } from "@/lib/skema";

export const PROBLEM_CONTENT_TYPE = "application/problem+json";
const PROBLEM_BASE_URI = "https://shiinalab.local/problems";

export interface ProblemErrorItem {
  field?: string;
  message: string;
  code?: string;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  errors?: ProblemErrorItem[];
}

export function problemResponse(
  problem: ProblemDetails,
  init?: ResponseInit,
): NextResponse {
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", PROBLEM_CONTENT_TYPE);

  return new NextResponse(JSON.stringify(problem), {
    ...init,
    status: problem.status,
    headers,
  });
}

function formatZodIssues(error: z.ZodError): ProblemErrorItem[] {
  return error.issues.map((issue) => {
    const field = issue.path.length > 0 ? issue.path.join(".") : undefined;
    return {
      ...(field ? { field } : {}),
      message: issue.message,
      code: issue.code,
    };
  });
}

export function problemValidasi(
  error: z.ZodError,
  options?: {
    status?: 400 | 422;
    type?: string;
    title?: string;
    detail?: string;
    instance?: string;
  },
): NextResponse {
  const status = options?.status ?? 422;
  return problemResponse({
    type:
      options?.type ??
      (status === 400
        ? `${PROBLEM_BASE_URI}/invalid-request`
        : `${PROBLEM_BASE_URI}/validation-error`),
    title:
      options?.title ??
      (status === 400 ? "Permintaan Tidak Valid" : "Validasi Isi Gagal"),
    status,
    detail:
      options?.detail ??
      "Satu atau lebih data yang dikirim tidak memenuhi ketentuan validasi.",
    ...(options?.instance ? { instance: options.instance } : {}),
    errors: formatZodIssues(error),
  });
}

export function problemQueryTidakValid(
  error: z.ZodError,
  instance?: string,
): NextResponse {
  return problemValidasi(error, {
    status: 400,
    type: `${PROBLEM_BASE_URI}/invalid-query`,
    title: "Parameter Query Tidak Valid",
    detail: "Satu atau lebih parameter query tidak valid.",
    instance,
  });
}

export function problemBelumMasuk(
  detail = "Autentikasi diperlukan untuk mengakses resource ini.",
  instance?: string,
): NextResponse {
  return problemResponse({
    type: `${PROBLEM_BASE_URI}/unauthorized`,
    title: "Unauthorized",
    status: 401,
    detail,
    ...(instance ? { instance } : {}),
  });
}

export function problemDilarang(
  detail = "Anda tidak memiliki izin untuk melakukan tindakan ini.",
  instance?: string,
): NextResponse {
  return problemResponse({
    type: `${PROBLEM_BASE_URI}/forbidden`,
    title: "Forbidden",
    status: 403,
    detail,
    ...(instance ? { instance } : {}),
  });
}

export function problemTidakDitemukan(
  detail: string,
  instance?: string,
): NextResponse {
  return problemResponse({
    type: `${PROBLEM_BASE_URI}/not-found`,
    title: "Resource Tidak Ditemukan",
    status: 404,
    detail,
    ...(instance ? { instance } : {}),
  });
}

export function problemKonflik(
  detail: string,
  instance?: string,
  errors?: ProblemErrorItem[],
): NextResponse {
  return problemResponse({
    type: `${PROBLEM_BASE_URI}/conflict`,
    title: "Konflik Data",
    status: 409,
    detail,
    ...(instance ? { instance } : {}),
    ...(errors && errors.length > 0 ? { errors } : {}),
  });
}

export function problemServer(
  detail = "Terjadi kesalahan internal pada server.",
  instance?: string,
): NextResponse {
  return problemResponse({
    type: `${PROBLEM_BASE_URI}/internal-server-error`,
    title: "Kesalahan Internal Server",
    status: 500,
    detail,
    ...(instance ? { instance } : {}),
  });
}

export async function bacaJsonBody(
  request: Request,
  instance?: string,
): Promise<
  { ok: true; data: Record<string, unknown> } | { ok: false; response: NextResponse }
> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return {
      ok: false,
      response: problemResponse({
        type: `${PROBLEM_BASE_URI}/invalid-json`,
        title: "JSON Tidak Valid",
        status: 400,
        detail: "Body permintaan tidak dapat dibaca sebagai JSON yang valid.",
        ...(instance ? { instance } : {}),
      }),
    };
  }

  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      response: problemResponse({
        type: `${PROBLEM_BASE_URI}/invalid-json`,
        title: "Format JSON Tidak Valid",
        status: 400,
        detail: "Body permintaan harus berupa objek JSON.",
        ...(instance ? { instance } : {}),
      }),
    };
  }

  return { ok: true, data: raw as Record<string, unknown> };
}

export function bacaIdParam(
  rawId: string,
  instance?: string,
): { ok: true; id: number } | { ok: false; response: NextResponse } {
  const hasil = skemaIdPositif.safeParse(rawId);
  if (!hasil.success) {
    return {
      ok: false,
      response: problemValidasi(hasil.error, {
        status: 400,
        type: `${PROBLEM_BASE_URI}/invalid-id`,
        title: "Parameter ID Tidak Valid",
        detail: "Parameter ID harus berupa bilangan bulat positif.",
        instance,
      }),
    };
  }

  return { ok: true, id: hasil.data };
}

export function ambilQueryObject(url: URL): Record<string, string> {
  const hasil: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    if (value !== "") {
      hasil[key] = value;
    }
  });
  return hasil;
}
