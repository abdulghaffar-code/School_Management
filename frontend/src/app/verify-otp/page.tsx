"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/layout/auth-shell";
import { Button } from "@/components/ui/button";
import { verifyOtp, requestPasswordRecovery } from "@/lib/auth";
import { ApiError } from "@/lib/api-client";

const OTP_LENGTH = 6;
const RESEND_SECONDS = 58;

function VerifyOtpForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const email = searchParams.get("email") ?? "";
  // Only ever present in non-production builds (the backend omits devOtp
  // from /auth/recover in production), so this dev banner vanishes in
  // production along with the query param itself.
  const devOtp = process.env.NODE_ENV !== "production" ? searchParams.get("devOtp") : null;

  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [seconds, setSeconds] = useState(RESEND_SECONDS);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (!email) router.replace("/forgot-password");
  }, [email, router]);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setInterval(() => setSeconds((s) => s - 1), 1000);
    return () => window.clearInterval(timer);
  }, [seconds]);

  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const timerLabel = `${minutes}:${String(secs).padStart(2, "0")}`;

  const handleChange = (index: number, value: string) => {
    const clean = value.replace(/[^0-9]/g, "").slice(-1);
    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    setError("");
    if (clean && index < OTP_LENGTH - 1) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const code = digits.join("");
    if (code.length !== OTP_LENGTH) {
      setError("Enter the complete 6 digit code.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const { resetToken } = await verifyOtp(email, code);
      router.push(`/reset-password?resetToken=${encodeURIComponent(resetToken)}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Verification failed. Please try again.");
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setSeconds(RESEND_SECONDS);
    try {
      await requestPasswordRecovery(email);
    } catch {
      // resend failures are non-fatal — the countdown restarts either way,
      // matching the original code's UI-only resend behavior.
    }
  };

  return (
    <AuthShell
      icon="shield"
      title="Verify OTP"
      description={`Enter the 6 digit verification code sent to ${email || "your registered email address"}.`}
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {devOtp && (
          <p className="rounded-lg bg-brand-50 px-3 py-2 text-center text-xs font-medium text-brand-700">
            No email provider is configured yet — your code is <span className="font-bold">{devOtp}</span>
          </p>
        )}
        <div className="flex justify-center gap-2.5">
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(el) => {
                inputsRef.current[index] = el;
              }}
              value={digit}
              onChange={(e) => handleChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              inputMode="numeric"
              maxLength={1}
              className="h-14 w-12 rounded-lg border border-border bg-white text-center text-xl font-bold text-navy-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              aria-label={`Digit ${index + 1}`}
            />
          ))}
        </div>
        {error && <p className="text-center text-sm text-critical">{error}</p>}

        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          <span className="inline-flex items-center gap-2">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="4" y="10" width="16" height="10" rx="2" />
              <path d="M8 10V7a4 4 0 018 0v3" />
            </svg>
            {submitting ? "Verifying..." : "Verify Code"}
          </span>
        </Button>

        <p className="text-center text-sm text-muted">
          Did not receive the code?{" "}
          {seconds > 0 ? (
            <span className="text-slate-400">
              Resend OTP <span className="font-semibold text-brand-600">in {timerLabel}</span>
            </span>
          ) : (
            <button type="button" onClick={handleResend} className="font-semibold text-brand-600 hover:text-brand-700">
              Resend OTP
            </button>
          )}
        </p>
      </form>
    </AuthShell>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense fallback={null}>
      <VerifyOtpForm />
    </Suspense>
  );
}
