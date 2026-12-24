import { AlertCircle, CheckCircle2, Crown, LogIn, ShieldCheck, X } from "lucide-react";
import { GmailVerificationPanel, PhoneVerificationPanel } from "@/components/VerificationPanels";
import { useAuth } from "@/contexts/AuthContext";

interface AccountViewProps {
  storeName: string;
  onPhoneSynced: (phoneE164: string, verified: boolean) => void;
  onOpenFullLogin: () => void;
  onOpenPlans?: () => void;
}

export function AccountView({
  storeName,
  onPhoneSynced,
  onOpenFullLogin,
  onOpenPlans,
}: AccountViewProps) {
  const { user, profile, localContactPhone, authError, clearError } = useAuth();

  const gmailVerified = Boolean(
    (profile?.email || user?.email) && (user?.emailVerified || profile?.gmailVerified),
  );
  const phoneVerified = Boolean(
    (profile?.phoneNumber || user?.phoneNumber) &&
      (user?.phoneNumber || profile?.phoneVerified),
  );
  const hasPhone = Boolean(profile?.phoneNumber || user?.phoneNumber || localContactPhone);
  const verifiedCount = Number(gmailVerified) + Number(phoneVerified);

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pt-6 pb-20 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div>
          <h1 className="font-display text-[clamp(24px,3vw,32px)] font-bold tracking-[-0.025em] text-[#111111]">
            Account &amp; Verification
          </h1>
          <p className="mt-1 text-[14px] text-[#6f6a64]">
            Manage your verified Gmail sign-in and store contact number.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenFullLogin}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#d9d4cd] bg-white px-4 text-[13px] font-medium text-[#111111] transition-colors hover:border-[#111111]"
        >
          <LogIn className="size-3.5" />
          Open Login Screen
        </button>
      </div>

      {/* Verification Status Summary Row */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#d9d4cd] bg-white p-4">
          <div className="text-[12px] font-medium text-[#6f6a64]">Verification Score</div>
          <div className="mt-1.5 flex items-center gap-2 font-mono text-[22px] font-semibold text-[#111111] tabular-nums">
            <ShieldCheck className="size-5 text-[#111111]" />
            <span>{verifiedCount} / 2</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#d9d4cd] bg-white p-4">
          <div className="text-[12px] font-medium text-[#6f6a64]">Gmail Status</div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[14px] font-semibold text-[#111111]">
            {gmailVerified ? (
              <>
                <CheckCircle2 className="size-4 text-[#15803d]" />
                <span className="text-[#15803d]">Verified</span>
              </>
            ) : (
              <span className="text-[#6f6a64]">Not signed in</span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#d9d4cd] bg-white p-4">
          <div className="text-[12px] font-medium text-[#6f6a64]">Contact Number</div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[14px] font-semibold">
            {phoneVerified ? (
              <>
                <CheckCircle2 className="size-4 text-[#15803d]" />
                <span className="text-[#15803d]">SMS Verified</span>
              </>
            ) : hasPhone ? (
              <span className="text-[#b45309]">Pending SMS</span>
            ) : (
              <span className="text-[#6f6a64]">Not added</span>
            )}
          </div>
        </div>
      </div>

      {authError && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-2.5 rounded-xl border border-[#e7c4c4] bg-[#fdf2f2] p-3.5 text-[13px] text-[#991b1b]"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{authError}</span>
          </div>
          <button
            type="button"
            onClick={clearError}
            aria-label="Dismiss error"
            className="shrink-0 rounded-md p-0.5 text-[#991b1b]/70 hover:text-[#991b1b]"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      <div className="space-y-4">
        <GmailVerificationPanel />
        <PhoneVerificationPanel
          recaptchaContainerId="sp-recaptcha-account"
          storeName={storeName}
          onPhoneSynced={onPhoneSynced}
        />
        {onOpenPlans && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#111111] bg-[#111111] p-5 text-white">
            <div className="flex items-start gap-3">
              <Crown className="mt-0.5 size-5 shrink-0 text-[#86efac]" />
              <div>
                <h3 className="font-display text-[15px] font-bold">ShelfPulse Premium Plans</h3>
                <p className="mt-0.5 text-[12px] text-white/75">
                  Monthly ₹200/- · Annual ₹2,000/- with 20% off offer (₹1,600/yr)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenPlans}
              className="h-10 shrink-0 rounded-xl bg-white px-4 text-[13px] font-semibold text-[#111111] hover:bg-[#f3f1ed]"
            >
              View Plans
            </button>
          </div>
        )}
      </div>

      <p className="mt-5 text-[12px] leading-relaxed text-[#6f6a64]">
        Verified contact numbers are saved privately to your account profile and automatically
        synced to Store &amp; Invoice Details so new invoices carry your latest contact number.
      </p>
    </div>
  );
}
