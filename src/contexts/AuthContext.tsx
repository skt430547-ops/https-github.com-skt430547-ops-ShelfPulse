import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  linkWithPhoneNumber,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  type ConfirmationResult,
  type User,
} from "firebase/auth";
import { auth, googleProvider } from "@/lib/firebase";
import {
  getFirebaseAuthErrorMessage,
  isValidE164Phone,
  loadOperatorProfile,
  upsertOperatorProfile,
  type OperatorProfile,
} from "@/services/authProfileService";

const GUEST_STORAGE_KEY = "shelfpulse_guest_mode_v1";
const LOCAL_PHONE_STORAGE_KEY = "shelfpulse_local_contact_phone_v1";

export interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  profile: OperatorProfile | null;
  profileLoading: boolean;
  guestMode: boolean;
  localContactPhone: string;
  authError: string | null;
  phoneProviderDisabled: boolean;
  signingInGoogle: boolean;
  sendingOtp: boolean;
  verifyingOtp: boolean;
  otpSentTo: string | null;
  clearError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  sendPhoneOtp: (phoneE164: string, containerId: string) => Promise<boolean>;
  verifyPhoneOtp: (otpCode: string, storeName?: string) => Promise<boolean>;
  resetOtpFlow: () => void;
  saveUnverifiedPhone: (phoneE164: string, storeName?: string) => Promise<boolean>;
  signOutAccount: () => Promise<void>;
  enterGuestMode: () => void;
  exitGuestMode: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<OperatorProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [guestMode, setGuestMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GUEST_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [localContactPhone, setLocalContactPhone] = useState<string>(() => {
    try {
      return localStorage.getItem(LOCAL_PHONE_STORAGE_KEY) ?? "";
    } catch {
      return "";
    }
  });

  const [authError, setAuthError] = useState<string | null>(null);
  const [phoneProviderDisabled, setPhoneProviderDisabled] = useState(false);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [recaptchaVerifier, setRecaptchaVerifier] = useState<RecaptchaVerifier | null>(null);

  const clearError = useCallback(() => {
    setAuthError(null);
  }, []);

  const clearRecaptcha = useCallback(() => {
    if (recaptchaVerifier) {
      try {
        recaptchaVerifier.clear();
      } catch {
        // Ignore stale verifier cleanup errors
      }
      setRecaptchaVerifier(null);
    }
  }, [recaptchaVerifier]);

  const hydrateUserProfile = useCallback(async (firebaseUser: User) => {
    setProfileLoading(true);
    try {
      const existing = await loadOperatorProfile(firebaseUser);
      if (existing) {
        setProfile(existing);
      } else {
        const created = await upsertOperatorProfile(firebaseUser);
        setProfile(created);
      }
    } catch (err) {
      console.error("Failed to sync operator profile:", err);
      // Keep local auth representation even if Firestore rules/network temporarily fail
      setProfile({
        uid: firebaseUser.uid,
        displayName: firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "Store Owner",
        photoURL: firebaseUser.photoURL ?? undefined,
        email: firebaseUser.email ?? "",
        gmailVerified: Boolean(firebaseUser.email && firebaseUser.emailVerified),
        phoneNumber: firebaseUser.phoneNumber ?? "",
        phoneVerified: Boolean(firebaseUser.phoneNumber),
        storeName: "ShelfPulse Grocery Store",
      });
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        setGuestMode(false);
        try {
          localStorage.removeItem(GUEST_STORAGE_KEY);
        } catch {
          // Ignore storage error
        }
        void hydrateUserProfile(firebaseUser);
      } else {
        setProfile(null);
        setProfileLoading(false);
      }
    });
    return unsubscribe;
  }, [hydrateUserProfile]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    setSigningInGoogle(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setUser(cred.user);
      setGuestMode(false);
      try {
        localStorage.removeItem(GUEST_STORAGE_KEY);
      } catch {
        // Ignore storage error
      }
      await upsertOperatorProfile(cred.user).then(setProfile).catch(() => hydrateUserProfile(cred.user));
      return true;
    } catch (err) {
      const mapped = getFirebaseAuthErrorMessage(err);
      setAuthError(mapped.message);
      return false;
    } finally {
      setSigningInGoogle(false);
    }
  }, [hydrateUserProfile]);

  const sendPhoneOtp = useCallback(
    async (phoneE164: string, containerId: string): Promise<boolean> => {
      setAuthError(null);
      if (!isValidE164Phone(phoneE164)) {
        setAuthError("Enter a valid contact number with country code (e.g. +91 9876543210).");
        return false;
      }

      setSendingOtp(true);
      try {
        clearRecaptcha();
        const containerEl = document.getElementById(containerId);
        if (!containerEl) {
          throw new Error("Verification widget failed to load. Please refresh and try again.");
        }
        containerEl.innerHTML = "";
        const verifier = new RecaptchaVerifier(auth, containerId, {
          size: "invisible",
        });
        setRecaptchaVerifier(verifier);

        const result = auth.currentUser
          ? await linkWithPhoneNumber(auth.currentUser, phoneE164, verifier)
          : await signInWithPhoneNumber(auth, phoneE164, verifier);

        setConfirmationResult(result);
        setOtpSentTo(phoneE164);
        setPhoneProviderDisabled(false);
        return true;
      } catch (err) {
        clearRecaptcha();
        const mapped = getFirebaseAuthErrorMessage(err);
        setAuthError(mapped.message);
        if (mapped.phoneProviderDisabled) {
          setPhoneProviderDisabled(true);
        }
        return false;
      } finally {
        setSendingOtp(false);
      }
    },
    [clearRecaptcha],
  );

  const verifyPhoneOtp = useCallback(
    async (otpCode: string, storeName?: string): Promise<boolean> => {
      setAuthError(null);
      const cleaned = otpCode.replace(/\D/g, "");
      if (cleaned.length !== 6) {
        setAuthError("Enter the 6-digit verification code sent to your phone.");
        return false;
      }
      if (!confirmationResult) {
        setAuthError("Request an OTP code first before verifying.");
        return false;
      }

      setVerifyingOtp(true);
      try {
        const cred = await confirmationResult.confirm(cleaned);
        await cred.user.reload();
        const refreshedUser = auth.currentUser ?? cred.user;
        setUser(refreshedUser);
        setOtpSentTo(null);
        setConfirmationResult(null);
        clearRecaptcha();

        const synced = await upsertOperatorProfile(refreshedUser, {
          phoneNumber: refreshedUser.phoneNumber ?? otpSentTo ?? undefined,
          storeName,
        });
        setProfile(synced);
        if (synced.phoneNumber) {
          setLocalContactPhone(synced.phoneNumber);
          try {
            localStorage.setItem(LOCAL_PHONE_STORAGE_KEY, synced.phoneNumber);
          } catch {
            // Ignore storage error
          }
        }
        setGuestMode(false);
        return true;
      } catch (err) {
        const mapped = getFirebaseAuthErrorMessage(err);
        setAuthError(mapped.message);
        return false;
      } finally {
        setVerifyingOtp(false);
      }
    },
    [clearRecaptcha, confirmationResult, otpSentTo],
  );

  const resetOtpFlow = useCallback(() => {
    setOtpSentTo(null);
    setConfirmationResult(null);
    clearRecaptcha();
    setAuthError(null);
  }, [clearRecaptcha]);

  const saveUnverifiedPhone = useCallback(
    async (phoneE164: string, storeName?: string): Promise<boolean> => {
      setAuthError(null);
      if (!isValidE164Phone(phoneE164)) {
        setAuthError("Enter a valid contact number before saving.");
        return false;
      }
      setLocalContactPhone(phoneE164);
      try {
        localStorage.setItem(LOCAL_PHONE_STORAGE_KEY, phoneE164);
      } catch {
        // Ignore storage error
      }
      if (auth.currentUser) {
        try {
          const synced = await upsertOperatorProfile(auth.currentUser, {
            phoneNumber: phoneE164,
            storeName,
          });
          setProfile(synced);
        } catch (err) {
          const mapped = getFirebaseAuthErrorMessage(err);
          setAuthError(mapped.message);
          return false;
        }
      }
      return true;
    },
    [],
  );

  const signOutAccount = useCallback(async () => {
    setAuthError(null);
    resetOtpFlow();
    await signOut(auth);
    setProfile(null);
    setUser(null);
    setGuestMode(false);
    try {
      localStorage.removeItem(GUEST_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  }, [resetOtpFlow]);

  const enterGuestMode = useCallback(() => {
    setGuestMode(true);
    try {
      localStorage.setItem(GUEST_STORAGE_KEY, "1");
    } catch {
      // Ignore storage error
    }
  }, []);

  const exitGuestMode = useCallback(() => {
    setGuestMode(false);
    try {
      localStorage.removeItem(GUEST_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      profile,
      profileLoading,
      guestMode,
      localContactPhone,
      authError,
      phoneProviderDisabled,
      signingInGoogle,
      sendingOtp,
      verifyingOtp,
      otpSentTo,
      clearError,
      signInWithGoogle,
      sendPhoneOtp,
      verifyPhoneOtp,
      resetOtpFlow,
      saveUnverifiedPhone,
      signOutAccount,
      enterGuestMode,
      exitGuestMode,
    }),
    [
      user,
      authReady,
      profile,
      profileLoading,
      guestMode,
      localContactPhone,
      authError,
      phoneProviderDisabled,
      signingInGoogle,
      sendingOtp,
      verifyingOtp,
      otpSentTo,
      clearError,
      signInWithGoogle,
      sendPhoneOtp,
      verifyPhoneOtp,
      resetOtpFlow,
      saveUnverifiedPhone,
      signOutAccount,
      enterGuestMode,
      exitGuestMode,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
