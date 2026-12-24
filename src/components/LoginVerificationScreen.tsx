import { AlertCircle, ArrowRight, CheckCircle2, ShieldCheck, X } from "lucide-react";
import { motion } from "motion/react";
import { GmailVerificationPanel, PhoneVerificationPanel } from "@/components/VerificationPanels";
import { useAuth } from "@/contexts/AuthContext";
import milkImg from "@/assets/images/amul_taaza_milk_1798124912971.jpg";
import chaiImg from "@/assets/images/tata_masala_chai_1798127043861.jpg";
import honeyImg from "@/assets/images/dabur_raw_honey_1798127043960.jpg";
import oatsImg from "@/assets/images/quaker_rolled_oats_1798127044247.jpg";

interface LoginVerificationScreenProps {
  storeName: string;
  onPhoneSynced: (phoneE164: string, verified: boolean) => void;
  onContinueToApp: () => void;
}

const SHOWCASE_ITEMS = [
  { name: "Taaza Milk", meta: "Dairy · 1 L", src: milkImg },
  { name: "Masala Chai", meta: "Beverages · 250 g", src: chaiImg },
  { name: "Raw Honey", meta: "Pantry · 400 g", src: honeyImg },
  { name: "Rolled Oats", meta: "Staples · 1 kg", src: oatsImg },
];

export function LoginVerificationScreen({
  storeName,
  onPhoneSynced,
  onContinueToApp,
}: LoginVerificationScreenProps) {
  const {
    user,
    profile,
    localContactPhone,
    authError,
    clearError,
    enterGuestMode,
  } = useAuth();

  const gmailVerified = Boolean(
    (profile?.email || user?.email) && (user?.emailVerified || profile?.gmailVerified),
  );
  const phoneVerified = Boolean(
    (profile?.phoneNumber || user?.phoneNumber) &&
      (user?.phoneNumber || profile?.phoneVerified),
  );
  const phoneSaved = Boolean(profile?.phoneNumber || user?.phoneNumber || localContactPhone);
  const verifiedSteps = Number(gmailVerified) + Number(phoneVerified);

  return (
    <div className="min-h-dvh bg-[#f3f1ed] text-[#111111]">
      <div className="mx-auto grid min-h-dvh w-full max-w-[1160px] grid-cols-1 lg:grid-cols-[1.02fr_0.98fr]">
        {/* Left Brand & Studio Shelf Showcase (Desktop) */}
        <section className="hidden flex-col justify-between px-10 py-10 lg:flex">
          <div>
            <div className="font-display text-[22px] font-bold tracking-[-0.03em] text-[#111111]">
              ShelfPulse
            </div>
            <h1 className="mt-10 max-w-[440px] font-display text-[clamp(32px,3.6vw,44px)] leading-[1.08] font-bold tracking-[-0.03em] text-[#111111]">
              Verify your store account and stay ahead of every shelf.
            </h1>
            <p className="mt-4 max-w-[420px] text-[15px] leading-relaxed text-[#6f6a64]">
              Sign in with your Gmail account and verify your store contact number to protect
              operator access and keep invoice details ready.
            </p>
          </div>

          <div className="my-8 grid grid-cols-4 gap-3">
            {SHOWCASE_ITEMS.map((item) => (
              <div
                key={item.name}
                className="overflow-hidden rounded-2xl border border-[#d9d4cd] bg-[#f8f6f2]"
              >
                <div className="aspect-[3/4] w-full overflow-hidden bg-[#f3f1ed]">
                  <img
                    src={item.src}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="px-2.5 py-2">
                  <div className="truncate text-[11px] font-semibold text-[#111111]">
                    {item.name}
                  </div>
                  <div className="truncate text-[10px] text-[#6f6a64]">{item.meta}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-4 border-t border-[#d9d4cd] pt-5 text-[12px] text-[#6f6a64]">
            <div>
              <div className="font-semibold text-[#111111]">FEFO Expiry Control</div>
              <div className="mt-0.5">Batch alerts &amp; markdowns</div>
            </div>
            <div>
              <div className="font-semibold text-[#111111]">Barcode &amp; QR Scan</div>
              <div className="mt-0.5">Camera restock &amp; checkout</div>
            </div>
            <div>
              <div className="font-semibold text-[#111111]">Profit &amp; Invoices</div>
              <div className="mt-0.5">Buy/sell margins on every sale</div>
            </div>
          </div>
        </section>

        {/* Right Login & Verification Form */}
        <section className="flex flex-col justify-center px-4 py-8 sm:px-8 lg:py-10">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="mx-auto w-full max-w-[460px]"
          >
            {/* Mobile Brand Header */}
            <div className="mb-6 lg:hidden">
              <div className="font-display text-[20px] font-bold tracking-[-0.03em] text-[#111111]">
                ShelfPulse
              </div>
              <h1 className="mt-2 font-display text-[26px] leading-[1.15] font-bold tracking-[-0.025em] text-[#111111]">
                Store Login &amp; Verification
              </h1>
              <p className="mt-1.5 text-[14px] text-[#6f6a64]">
                Verify your Gmail and contact number to access your store dashboard.
              </p>
            </div>

            {/* Verification Progress Summary */}
            <div className="mb-4 flex items-center justify-between border-b border-[#d9d4cd] pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-[#111111]" />
                <span className="font-display text-[15px] font-semibold text-[#111111]">
                  Identity Verification
                </span>
              </div>
              <span className="font-mono text-[12px] font-semibold text-[#111111] tabular-nums">
                {verifiedSteps} / 2 Verified
              </span>
            </div>

            {/* Error Notice */}
            {authError && (
              <div
                role="alert"
                className="mb-4 flex items-start justify-between gap-2.5 rounded-xl border border-[#e7c4c4] bg-[#fdf2f2] p-3.5 text-[13px] leading-snug text-[#991b1b]"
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

            {/* Step 1: Gmail Sign-In & Verification */}
            <div className="space-y-4">
              <GmailVerificationPanel />

              {/* Step 2: Contact Number Verification */}
              <PhoneVerificationPanel
                recaptchaContainerId="sp-recaptcha-login"
                storeName={storeName}
                onPhoneSynced={onPhoneSynced}
              />
            </div>

            {/* Entry Controls */}
            <div className="mt-5 space-y-2.5">
              {user ? (
                <button
                  type="button"
                  onClick={onContinueToApp}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-5 text-[14px] font-semibold text-white transition-[background-color,transform] hover:bg-black active:scale-[0.99]"
                >
                  {verifiedSteps === 2 ? (
                    <CheckCircle2 className="size-4" />
                  ) : null}
                  <span>
                    {verifiedSteps === 2
                      ? "Enter ShelfPulse (Fully Verified)"
                      : phoneSaved
                        ? "Continue to ShelfPulse"
                        : "Enter ShelfPulse"}
                  </span>
                  <ArrowRight className="size-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    enterGuestMode();
                    onContinueToApp();
                  }}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#d9d4cd] bg-white/70 px-4 text-[13px] font-medium text-[#6f6a64] transition-colors hover:border-[#111111] hover:bg-white hover:text-[#111111]"
                >
                  <span>Continue without signing in (Local Store)</span>
                  <ArrowRight className="size-3.5" />
                </button>
              )}

              <p className="text-center text-[11px] leading-relaxed text-[#6f6a64]">
                Private contact details are protected by owner-only Firebase security rules.
              </p>
            </div>
          </motion.div>
        </section>
      </div>
    </div>
  );
}
