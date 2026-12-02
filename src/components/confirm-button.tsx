"use client";

/** Plain submit button that asks for confirmation (works inside menus and bulk bars). */
export function ConfirmButton({
  message,
  className,
  children,
  name,
  value,
  formAction,
  disabled,
}: {
  message: string;
  className?: string;
  children: React.ReactNode;
  name?: string;
  value?: string;
  formAction?: (fd: FormData) => void | Promise<void>;
  disabled?: boolean;
}) {
  return (
    <button
      type="submit"
      name={name}
      value={value}
      formAction={formAction}
      disabled={disabled}
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
