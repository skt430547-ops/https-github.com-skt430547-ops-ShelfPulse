import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock3,
  Loader2,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import {
  COUNTRY_CODES,
  formatFriendlyPhone,
  isValidE164Phone,
  normalizeE164,
  splitE164Phone,
} from "@/services/authProfileService";
import { cn } from "@/lib/utils";

function GoogleGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.3a7.22 7.22 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4.01-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75Z"
      />
    </svg>
  );
}

interface GmailVerificationPanelProps {
  onSuccess?: () => void;
  compact?: boolean;
}

export function GmailVerificationPanel({
  onSuccess,
  compact = false,
}: GmailVerificationPanelProps) {
  const { user, profile, signingInGoogle, signInWithGoogle, signOutAccount } = useAuth();
  const email = profile?.email || user?.email || "";
  const isVerified = Boolean(email && (user?.emailVerified || profile?.gmailVerified));

  const handleGoogleSignIn = async () => {
    const ok = await signInWithGoogle();
    if (ok && onSuccess) onSuccess();
  };

  return (
    <div
      className={cn(
        "rounded-2xl border border-[#d9d4cd] bg-white",
        compact ? "p-4" : "p-5",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#f3f1ed] text-[#111111]">
            <Mail className="size-4" strokeWidth={1.9} />
          </div>
          <div>
            <h3 className="font-display text-[15px] font-semibold text-[#111111]">
              Gmail Account
            </h3>
            <p className="text-[12px] text-[#6f6a64]">
              Google-verified sign-in for your store account
            </p>
          </div>
        </div>

        {isVerified ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[#15803d]">
            <CheckCircle2 className="size-3.5" />
            Verified
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-medium text-[#6f6a64]">
            <Clock3 className="size-3.5" />
            Required
          </span>
        )}
      </div>

      {email ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e4dfd8] bg-[#f8f6f2] px-3.5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {user?.photoURL || profile?.photoURL ? (
              <img
                src={user?.photoURL || profile?.photoURL}
                alt=""
                referrerPolicy="no-referrer"
                className="size-9 shrink-0 rounded-full border border-[#d9d4cd] object-cover"
              />
            ) : (
              <div className="grid size-9 shrink-0 place-items-center rounded-full bg-[#111111] font-display text-[13px] font-semibold text-white">
                {(profile?.displayName || email).slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-[#111111]">
                {profile?.displayName || user?.displayName || "Store Owner"}
              </div>
              <div className="truncate font-mono text-[12px] text-[#6f6a64]">{email}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={signingInGoogle}
              className="h-9 rounded-lg border border-[#d9d4cd] bg-white px-3 text-[12px] font-medium text-[#111111] transition-colors hover:border-[#111111] disabled:opacity-60"
            >
              Switch
            </button>
            <button
              type="button"
              onClick={() => void signOutAccount()}
              className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-[12px] font-medium text-[#b91c1c] transition-colors hover:bg-[#b91c1c]/8"
            >
              <LogOut className="size-3.5" />
              Sign out
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={signingInGoogle}
            className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#cfc9c0] bg-white px-4 text-[14px] font-semibold text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[border-color,background-color,transform] hover:border-[#111111] hover:bg-[#faf9f7] active:scale-[0.99] disabled:opacity-60"
          >
            {signingInGoogle ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <GoogleGlyph className="size-[18px]" />
            )}
            <span>{signingInGoogle ? "Connecting Google..." : "Continue with Google (Gmail)"}</span>
          </button>
          <p className="mt-2.5 text-[11px] leading-relaxed text-[#6f6a64]">
            Uses secure Google popup authentication. Your email is stored privately and only visible
            to your account.
          </p>
        </div>
      )}
    </div>
  );
}

interface PhoneVerificationPanelProps {
  recaptchaContainerId: string;
  storeName?: string;
  onPhoneSynced?: (phoneE164: string, verified: boolean) => void;
  compact?: boolean;
}

export function PhoneVerificationPanel({
  recaptchaContainerId,
  storeName,
  onPhoneSynced,
  compact = false,
}: PhoneVerificationPanelProps) {
  const {
    user,
    profile,
    localContactPhone,
    sendingOtp,
    verifyingOtp,
    otpSentTo,
    phoneProviderDisabled,
    sendPhoneOtp,
    verifyPhoneOtp,
    resetOtpFlow,
    saveUnverifiedPhone,
  } = useAuth();

  const existingPhone = profile?.phoneNumber || user?.phoneNumber || localContactPhone || "";
  const initialSplit = splitE164Phone(existingPhone);

  const [countryCode, setCountryCode] = useState<string>(initialSplit.countryCode);
  const [localNumber, setLocalNumber] = useState<string>(initialSplit.localNumber);
  const [otpInput, setOtpInput] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (existingPhone && !localNumber && !otpSentTo) {
      const parsed = splitE164Phone(existingPhone);
      setCountryCode(parsed.countryCode);
      setLocalNumber(parsed.localNumber);
    }
  }, [existingPhone, localNumber, otpSentTo]);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResendSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  const phoneE164 = normalizeE164(countryCode, localNumber);
  const phoneLooksValid = isValidE164Phone(phoneE164);
  const isSmsVerified = Boolean(
    existingPhone &&
      ((user?.phoneNumber && user.phoneNumber === existingPhone) || profile?.phoneVerified),
  );
  const currentCountry = COUNTRY_CODES.find((c) => c.code === countryCode) ?? COUNTRY_CODES[0];

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(false);
    const ok = await sendPhoneOtp(phoneE164, recaptchaContainerId);
    if (ok) {
      setResendSeconds(45);
      setOtpInput("");
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await verifyPhoneOtp(otpInput, storeName);
    if (ok) {
      setOtpInput("");
      setResendSeconds(0);
      if (onPhoneSynced) onPhoneSynced(phoneE164, true);
    }
  };

  const handleSavePending = async () => {
    const ok = await saveUnverifiedPhone(phoneE164, storeName);
    if (ok) {
      setSavedNotice(true);
      if (onPhoneSynced) onPhoneSynced(phoneE164, false);
      window.setTimeout(() => setSavedNotice(false), 3000);
    }
  };

  return (
    <div
      className={cn(
        "rounded-2xl border border-[#d9d4cd] bg-white",
        compact ? "p-4" : "p-5",
      )}
    >
      {/* Hidden container required by Firebase RecaptchaVerifier */}
      <div id={recaptchaContainerId} className="hidden" aria-hidden="true" />

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#f3f1ed] text-[#111111]">
            <Phone className="size-4" strokeWidth={1.9} />
          </div>
          <div>
            <h3 className="font-display text-[15px] font-semibold text-[#111111]">
              Contact Number Verification
            </h3>
            <p className="text-[12px] text-[#6f6a64]">
              {user
                ? "Link and verify your phone number via SMS OTP"
                : "Sign in with a verified mobile number or link later"}
            </p>
          </div>
        </div>

        {isSmsVerified ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[#15803d]">
            <ShieldCheck className="size-3.5" />
            SMS Verified
          </span>
        ) : existingPhone ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[#b45309]">
            <Clock3 className="size-3.5" />
            Pending SMS
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-medium text-[#6f6a64]">
            Unverified
          </span>
        )}
      </div>

      {existingPhone && !otpSentTo && (
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e4dfd8] bg-[#f8f6f2] px-3.5 py-2.5 text-[12px]">
          <span className="font-mono font-semibold text-[#111111] tabular-nums">
            {formatFriendlyPhone(existingPhone)}
          </span>
          <span className={isSmsVerified ? "font-medium text-[#15803d]" : "text-[#b45309]"}>
            {isSmsVerified ? "Verified with Firebase Phone Auth" : "Saved · SMS OTP not yet verified"}
          </span>
        </div>
      )}

      {!otpSentTo ? (
        <form onSubmit={handleSendOtp} className="mt-4 space-y-3">
          <div>
            <label className="text-[12px] font-medium text-[#111111]" htmlFor={`${recaptchaContainerId}-phone`}>
              Mobile / Contact Number
            </label>
            <div className="mt-1.5 flex gap-2">
              <select
                aria-label="Country code"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="h-11 shrink-0 rounded-xl border border-[#d9d4cd] bg-white px-2.5 font-mono text-[13px] font-medium text-[#111111] focus:border-[#111111] focus:outline-none"
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
              <input
                id={`${recaptchaContainerId}-phone`}
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                value={localNumber}
                onChange={(e) => setLocalNumber(e.target.value.replace(/[^\d\s-]/g, ""))}
                placeholder={currentCountry.sample}
                className="h-11 w-full min-w-0 rounded-xl border border-[#d9d4cd] bg-white px-3 font-mono text-[14px] text-[#111111] tabular-nums placeholder:text-[#9c958c] focus:border-[#111111] focus:outline-none"
              />
            </div>
            {localNumber && !phoneLooksValid && (
              <p className="mt-1 text-[11px] text-[#b91c1c]">
                Enter a valid mobile number (7–15 digits including country code).
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={!phoneLooksValid || sendingOtp}
              className="inline-flex h-11 flex-1 min-w-[170px] items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 text-[13px] font-medium text-white transition-[background-color,transform] hover:bg-black active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {sendingOtp ? <Loader2 className="size-4 animate-spin" /> : null}
              {sendingOtp ? "Sending OTP..." : isSmsVerified ? "Re-verify with OTP" : "Send Verification OTP"}
            </button>

            <button
              type="button"
              onClick={handleSavePending}
              disabled={!phoneLooksValid || sendingOtp}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-[#d9d4cd] bg-white px-4 text-[13px] font-medium text-[#111111] transition-colors hover:border-[#111111] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {savedNotice ? "Saved" : "Save Number"}
            </button>
          </div>

          {savedNotice && (
            <p className="text-[12px] font-medium text-[#15803d]">
              Contact number saved and synced to your invoice profile (pending SMS OTP confirmation).
            </p>
          )}

          {phoneProviderDisabled && (
            <div className="flex items-start gap-2 rounded-xl border border-[#e6d5b8] bg-[#fdf7ec] p-3 text-[12px] leading-relaxed text-[#784708]">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-[#b45309]" />
              <span>
                To send live SMS OTPs, enable <strong>Phone</strong> in your Firebase Console under{" "}
                <strong>Authentication → Sign-in method</strong> and add this app domain under{" "}
                <strong>Authorized domains</strong>. You can still save your number now and finish
                SMS verification once enabled.
              </span>
            </div>
          )}
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
          <div className="rounded-xl border border-[#e4dfd8] bg-[#f8f6f2] px-3.5 py-2.5 text-[12px] text-[#6f6a64]">
            Enter the 6-digit verification code sent to{" "}
            <span className="font-mono font-semibold text-[#111111]">{formatFriendlyPhone(otpSentTo)}</span>
          </div>

          <div>
            <label className="text-[12px] font-medium text-[#111111]" htmlFor={`${recaptchaContainerId}-otp`}>
              6-Digit OTP Code
            </label>
            <input
              id={`${recaptchaContainerId}-otp`}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              className="mt-1.5 h-12 w-full rounded-xl border border-[#d9d4cd] bg-white px-4 text-center font-mono text-[20px] font-semibold tracking-[0.42em] text-[#111111] tabular-nums placeholder:text-[#c7c1b9] focus:border-[#111111] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={otpInput.length !== 6 || verifyingOtp}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 text-[13px] font-medium text-white transition-[background-color,transform] hover:bg-black active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {verifyingOtp ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
            {verifyingOtp ? "Verifying Code..." : "Verify & Confirm Number"}
          </button>

          <div className="flex items-center justify-between text-[12px]">
            <button
              type="button"
              onClick={resetOtpFlow}
              className="font-medium text-[#6f6a64] underline underline-offset-4 hover:text-[#111111]"
            >
              Change number
            </button>
            <button
              type="button"
              disabled={resendSeconds > 0 || sendingOtp}
              onClick={() => {
                void sendPhoneOtp(otpSentTo, recaptchaContainerId).then((ok) => {
                  if (ok) setResendSeconds(45);
                });
              }}
              className="font-medium text-[#111111] disabled:cursor-not-allowed disabled:text-[#9c958c]"
            >
              {resendSeconds > 0 ? `Resend OTP in ${resendSeconds}s` : "Resend OTP"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
