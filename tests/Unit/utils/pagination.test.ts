import { describe, expect, it } from "vitest";

import { PAGINATION_DEFAULTS, parsePagination } from "@/lib/utils/pagination";

const params = (query: string) => new URLSearchParams(query);

describe("parsePagination", () => {
  it("defaults to limit=50 from offset=0 with an inclusive window", () => {
    const result = parsePagination(params(""));

    expect(result).toEqual({ from: 0, to: 49, limit: PAGINATION_DEFAULTS.limit, offset: 0 });
  });

  it("honours an explicit limit", () => {
    const result = parsePagination(params("limit=10"));

    expect(result).toMatchObject({ from: 0, to: 9, limit: 10, offset: 0 });
  });

  it("clamps a limit above the hard ceiling of 100", () => {
    const result = parsePagination(params("limit=9999"));

    expect(result.limit).toBe(PAGINATION_DEFAULTS.maxLimit);
    expect(result.to).toBe(PAGINATION_DEFAULTS.maxLimit - 1);
  });

  it("accepts the pageSize alias", () => {
    expect(parsePagination(params("pageSize=5")).limit).toBe(5);
  });

  it("reads limit=0 as 'no pagination' and disables the window", () => {
    const result = parsePagination(params("limit=0"));

    expect(result).toEqual({ from: null, to: null, limit: 0, offset: 0 });
  });

  it("translates a 1-based page into an offset", () => {
    expect(parsePagination(params("page=1&limit=10")).offset).toBe(0);
    expect(parsePagination(params("page=3&limit=10")).offset).toBe(20);
    expect(parsePagination(params("page=3&limit=10")).from).toBe(20);
  });

  it("lets an explicit offset win over page", () => {
    const result = parsePagination(params("offset=5&page=3&limit=10"));

    expect(result.offset).toBe(5);
    expect(result.from).toBe(5);
  });

  it("treats a page below 1 as the first page", () => {
    expect(parsePagination(params("page=0&limit=10")).offset).toBe(0);
  });

  it("degrades malformed numeric values to the defaults instead of throwing", () => {
    expect(parsePagination(params("limit=abc")).limit).toBe(PAGINATION_DEFAULTS.limit);
    expect(parsePagination(params("offset=abc")).offset).toBe(0);
    expect(parsePagination(params("limit=0x10")).limit).toBe(PAGINATION_DEFAULTS.limit);
  });
});
