"use client";

import type { ButtonHTMLAttributes } from "react";

/** Asks one plain-language question before a destructive action submits. */
export function ConfirmButton({ message, ...rest }: { message: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...rest} onClick={(e) => { if (!confirm(message)) e.preventDefault(); }} />;
}
