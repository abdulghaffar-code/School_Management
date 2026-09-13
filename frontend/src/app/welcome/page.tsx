"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AuthShell } from "@/components/layout/auth-shell";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/session";
import { roleHome } from "@/lib/nav";
import { magicLogin } from "@/lib/auth";
import { ApiError } from "@/lib/api-client";

/** Landing page for a welcome email's one-click login link
 * (?token=...) — redeems it via magicLogin (same cookie-setting shape as
 * a normal login, just a different entry point) and continues straight
 * to the optional Change Password step when the account still has
 * mustChangePassword set, same as a manual first login would. */
function WelcomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setUser } = useSession();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const token = searchParams.get("token");
    if (!token) {
      setErrorMessage("This login link is missing its token.");
      return;
    }
    let cancelled = false;
    magicLogin(token)
      .then((user) => {
        if (cancelled) return;
        setUser(user);
        router.replace(user.mustChangePassword ? "/change-password" : (roleHome[user.role] ?? "/workspace"));
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMessage(err instanceof ApiError ? err.message : "This login link is invalid or has expired.");
      });
    return () => {
      cancelled = true;
    };
    // Runs once on mount — redeeming the token is a one-time action, not
    // something that should re-fire if setUser/router identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  if (errorMessage) {
    return (
      <AuthShell icon="alert-triangle" title="Login link didn&rsquo;t work" description={errorMessage}>
        <Link href="/login">
          <Button className="w-full">Go to Login</Button>
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell icon="cap" title="Signing you in..." description="Just a moment while we verify your login link.">
      <div className="flex justify-center py-4">
        <Icon name="loader" size={28} className="animate-spin text-brand-500" />
      </div>
    </AuthShell>
  );
}

export default function WelcomePage() {
  return (
    <Suspense fallback={null}>
      <WelcomeContent />
    </Suspense>
  );
}
