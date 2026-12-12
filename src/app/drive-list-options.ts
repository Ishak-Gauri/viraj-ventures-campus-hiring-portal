/** Shared by the server page and the client filter bar. Keep this file free of "use client". */
export const SORTS = [
  { value: "closing", label: "Closing soon" },
  { value: "newest", label: "Newest" },
  { value: "name", label: "Name A–Z" },
] as const;
export const SIZES = [10, 20, 50] as const;
export const DEFAULT_SIZE = 10;
