import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "../ui/icon";

export function AuthShell({
  icon = "cap",
  title,
  description,
  children,
  footer,
  footerHref = "/login",
  footerLabel = "Back to Login",
}: {
  icon?: IconName;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  footerHref?: string;
  footerLabel?: string;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 py-10">
      <div className="w-full max-w-md">
        <div className="rounded-2xl border border-border bg-white p-8 shadow-sm">
          <div className="flex flex-col items-center text-center">
            <span className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              <Icon name={icon} size={26} />
            </span>
            <h1 className="text-2xl font-bold text-navy-900">{title}</h1>
            {description && <p className="mt-2 text-sm text-muted">{description}</p>}
          </div>
          <div className="mt-7">{children}</div>
        </div>
        <div className="mt-6 text-center">
          {footer ?? (
            <Link href={footerHref} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700">
              <Icon name="arrow-left" size={14} />
              {footerLabel}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
