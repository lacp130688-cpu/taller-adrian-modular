import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/errors/api-error";

const { pdfMock, getUserMock } = vi.hoisted(() => ({
  pdfMock: { generarPdfServicio: vi.fn() },
  getUserMock: vi.fn(),
}));

vi.mock("@/infrastructure/helpers/pdf/recibo-pdf.service", () => ({
  ReciboPdfService: class {
    constructor() {
      return pdfMock;
    }
  },
}));
vi.mock("@/lib/auth/get-user", () => ({ getUser: getUserMock }));

import { NextRequest } from "next/server";

import { GET } from "@/app/api/servicios/[id]/recibo/route";

const admin = { userId: "a", email: "a@x.com", role: "ADMIN" };
const cliente = { userId: "c", email: "c@x.com", role: "CLIENTE" };

function get(id: string) {
  return new NextRequest(`http://localhost/api/servicios/${id}/recibo`, { method: "GET" });
}

/** Next.js hands dynamic segments through this object. */
function ctx(id: string) {
  return { params: { id } };
}

beforeEach(() => vi.clearAllMocks());

describe("GET /api/servicios/[id]/recibo", () => {
  it("streams the PDF with the right headers for an admin", async () => {
    getUserMock.mockResolvedValue(admin);
    pdfMock.generarPdfServicio.mockResolvedValue(Uint8Array.from([1, 2, 3, 4]));

    const response = await GET(get("5"), ctx("5"));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toContain('filename="recibo-servicio-');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(Uint8Array.from([1, 2, 3, 4]));
    expect(pdfMock.generarPdfServicio).toHaveBeenCalledWith(5, undefined);
  });

  it("labels the file with the zero-padded service id", async () => {
    getUserMock.mockResolvedValue(admin);
    pdfMock.generarPdfServicio.mockResolvedValue(Uint8Array.from([1]));

    const response = await GET(get("5"), ctx("5"));

    expect(response.headers.get("content-disposition")).toContain("CITA-005");
  });

  it("answers 400 for a non-numeric id before calling the PDF service", async () => {
    getUserMock.mockResolvedValue(admin);

    const response = await GET(get("abc"), ctx("abc"));

    expect(response.status).toBe(400);
    expect(pdfMock.generarPdfServicio).not.toHaveBeenCalled();
  });

  it("answers 404 when the service order does not exist", async () => {
    getUserMock.mockResolvedValue(admin);
    pdfMock.generarPdfServicio.mockRejectedValue(ApiError.notFound("Orden de servicio no encontrada"));

    expect((await GET(get("9"), ctx("9"))).status).toBe(404);
  });

  it("answers 401 unauthenticated and 403 for a non-admin", async () => {
    getUserMock.mockRejectedValue(ApiError.unauthorized());
    expect((await GET(get("5"), ctx("5"))).status).toBe(401);

    getUserMock.mockResolvedValue(cliente);
    expect((await GET(get("5"), ctx("5"))).status).toBe(403);
  });
});
