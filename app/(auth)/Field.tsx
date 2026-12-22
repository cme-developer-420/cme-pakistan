"use client";

import { useState, type ComponentProps } from "react";
import { Icon } from "@/components/Icon";

type IconName = Parameters<typeof Icon>[0]["name"];

/** The one field style of login, signup and password reset: label, icon, input. */
export function Field({ label, icon, hint, ...input }: { label: string; icon: IconName; hint?: string } & ComponentProps<"input">) {
  return (
    <label>{label}
      <span className="field"><Icon name={icon} size={18} /><input {...input} /></span>
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function PasswordField({ label = "Password", hint, ...input }: { label?: string; hint?: string } & ComponentProps<"input">) {
  const [show, setShow] = useState(false);
  return (
    <label>{label}
      <span className="field">
        <Icon name="lock" size={18} />
        <input name="password" required {...input} type={show ? "text" : "password"} />
        <button type="button" className="reveal" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} onClick={() => setShow((s) => !s)}>
          <Icon name={show ? "eye-off" : "eye"} size={18} />
        </button>
      </span>
      {hint && <small>{hint}</small>}
    </label>
  );
}
