// Shared (server-safe) styles for ActionMenu items.
export const menuItem =
  "flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-brand-50 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40";
export const menuDanger =
  "flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40";

export function MenuDivider() {
  return <div className="my-1 border-t border-slate-100" />;
}
