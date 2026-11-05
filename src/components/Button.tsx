import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router-dom";

type Variant = "primary" | "secondary" | "danger";

interface Common {
  variant?: Variant;
  large?: boolean;
  block?: boolean;
  children: ReactNode;
}

function classes({ variant = "primary", large, block }: Common) {
  return ["btn", `btn-${variant}`, large ? "btn-large" : "", block ? "btn-block" : ""].filter(Boolean).join(" ");
}

export function Button({ variant, large, block, children, type = "button", ...rest }: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={classes({ variant, large, block, children })} {...rest}>
      {children}
    </button>
  );
}

export function ButtonLink({ to, variant, large, block, children }: Common & { to: string }) {
  return (
    <Link to={to} className={classes({ variant, large, block, children })}>
      {children}
    </Link>
  );
}
