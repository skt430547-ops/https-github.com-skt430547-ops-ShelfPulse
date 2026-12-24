import type { User } from "firebase/auth";
import {
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "@/lib/firebase";

// Constraints synced verbatim with firebase-blueprint.json
export const PROFILE_CONSTRAINTS = {
  UID_MAX: 128,
  UID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  DISPLAY_NAME_MAX: 120,
  PHOTO_URL_MAX: 1024,
  EMAIL_MAX: 254,
  EMAIL_PATTERN: /^$|^[^@\s]+@[^@\s]+\.[^@\s]+$/,
  PHONE_MAX: 16,
  PHONE_PATTERN: /^$|^\+[1-9][0-9]{6,14}$/,
  STORE_NAME_MAX: 160,
} as const;

export interface OperatorProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  email: string;
  gmailVerified: boolean;
  phoneNumber: string;
  phoneVerified: boolean;
  storeName: string;
}

export const COUNTRY_CODES = [
  { code: "+91", label: "IN +91", sample: "9876543210" },
  { code: "+1", label: "US +1", sample: "4155550199" },
  { code: "+44", label: "UK +44", sample: "7700900123" },
  { code: "+971", label: "UAE +971", sample: "501234567" },
  { code: "+65", label: "SG +65", sample: "81234567" },
  { code: "+61", label: "AU +61", sample: "412345678" },
] as const;

export function normalizeE164(countryCode: string, rawNumber: string): string {
  const digits = rawNumber.replace(/[^\d]/g, "");
  if (!digits) return "";
  const prefix = countryCode.startsWith("+") ? countryCode : `+${countryCode.replace(/[^\d]/g, "")}`;
  const full = `${prefix}${digits}`;
  return full.slice(0, PROFILE_CONSTRAINTS.PHONE_MAX);
}

export function isValidE164Phone(phone: string): boolean {
  if (!phone) return false;
  return (
    phone.length >= 8 &&
    phone.length <= PROFILE_CONSTRAINTS.PHONE_MAX &&
    PROFILE_CONSTRAINTS.PHONE_PATTERN.test(phone) &&
    /^\+[1-9][0-9]{6,14}$/.test(phone)
  );
}

export function splitE164Phone(phone: string): { countryCode: string; localNumber: string } {
  if (!phone) return { countryCode: "+91", localNumber: "" };
  const match = COUNTRY_CODES.find((c) => phone.startsWith(c.code));
  if (match) {
    return {
      countryCode: match.code,
      localNumber: phone.slice(match.code.length),
    };
  }
  return { countryCode: "+91", localNumber: phone.replace(/^\+/, "") };
}

export function formatFriendlyPhone(phone: string): string {
  if (!phone) return "Not added";
  const { countryCode, localNumber } = splitE164Phone(phone);
  if (countryCode === "+91" && localNumber.length === 10) {
    return `+91 ${localNumber.slice(0, 5)} ${localNumber.slice(5)}`;
  }
  return `${countryCode} ${localNumber}`;
}

export function getFirebaseAuthErrorMessage(err: unknown): {
  message: string;
  phoneProviderDisabled?: boolean;
} {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code ?? "")
      : "";

  switch (code) {
    case "auth/popup-closed-by-user":
      return { message: "Google sign-in popup was closed before finishing. Please try again." };
    case "auth/popup-blocked":
      return {
        message: "Browser blocked the Google sign-in popup. Please allow popups for this site and try again.",
      };
    case "auth/cancelled-popup-request":
      return { message: "Previous sign-in request was cancelled. Please tap again." };
    case "auth/account-exists-with-different-credential":
      return { message: "This account is already linked with another sign-in method." };
    case "auth/network-request-failed":
      return { message: "Network error. Check your internet connection and try again." };
    case "auth/operation-not-allowed":
    case "auth/billing-not-enabled":
      return {
        phoneProviderDisabled: true,
        message:
          "SMS OTP is not enabled on this Firebase project yet. Enable Phone Authentication in Firebase Console (Authentication → Sign-in method → Phone), or save your contact number below as pending verification.",
      };
    case "auth/captcha-check-failed":
    case "auth/invalid-app-credential":
      return {
        phoneProviderDisabled: true,
        message:
          "reCAPTCHA verification failed for this domain. Add this app domain under Firebase Console → Authentication → Settings → Authorized domains, or save your number below while SMS setup is pending.",
      };
    case "auth/invalid-phone-number":
      return { message: "Enter a valid contact number including digits only (e.g. 9876543210)." };
    case "auth/too-many-requests":
      return { message: "Too many verification attempts. Please wait a minute and try again." };
    case "auth/invalid-verification-code":
      return { message: "Incorrect 6-digit OTP code. Please double-check and re-enter." };
    case "auth/code-expired":
      return { message: "This OTP code has expired. Tap Resend OTP to get a fresh code." };
    case "auth/credential-already-in-use":
      return { message: "This contact number is already verified on another account." };
    default: {
      const msg = err instanceof Error ? err.message : "Authentication failed. Please try again.";
      return { message: msg };
    }
  }
}

function clampString(value: string | null | undefined, max: number): string {
  if (!value) return "";
  return value.trim().slice(0, max);
}

function sanitizeEmail(email: string | null | undefined): string {
  const cleaned = clampString(email, PROFILE_CONSTRAINTS.EMAIL_MAX);
  return PROFILE_CONSTRAINTS.EMAIL_PATTERN.test(cleaned) ? cleaned : "";
}

function sanitizePhone(phone: string | null | undefined): string {
  const cleaned = clampString(phone, PROFILE_CONSTRAINTS.PHONE_MAX);
  return PROFILE_CONSTRAINTS.PHONE_PATTERN.test(cleaned) ? cleaned : "";
}

export async function loadOperatorProfile(user: User): Promise<OperatorProfile | null> {
  const uid = user.uid;
  if (!PROFILE_CONSTRAINTS.UID_PATTERN.test(uid)) return null;

  const publicPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/profile`;

  try {
    const [pubSnap, privSnap] = await Promise.all([
      getDoc(doc(db, "users", uid)),
      getDoc(doc(db, "users", uid, "private", "profile")),
    ]);

    if (!pubSnap.exists() || !privSnap.exists()) {
      return null;
    }

    const pub = pubSnap.data();
    const priv = privSnap.data();

    return {
      uid,
      displayName: clampString(String(pub.displayName ?? user.displayName ?? "Store Owner"), PROFILE_CONSTRAINTS.DISPLAY_NAME_MAX),
      photoURL: typeof pub.photoURL === "string" ? pub.photoURL : user.photoURL ?? undefined,
      email: sanitizeEmail(String(priv.email ?? user.email ?? "")),
      gmailVerified: Boolean(priv.gmailVerified),
      phoneNumber: sanitizePhone(String(priv.phoneNumber ?? user.phoneNumber ?? "")),
      phoneVerified: Boolean(priv.phoneVerified),
      storeName: clampString(String(priv.storeName ?? "ShelfPulse Grocery Store"), PROFILE_CONSTRAINTS.STORE_NAME_MAX),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${publicPath} | ${privatePath}`);
  }
}

export async function upsertOperatorProfile(
  user: User,
  patch: {
    phoneNumber?: string;
    storeName?: string;
  } = {},
): Promise<OperatorProfile> {
  const uid = user.uid;
  const publicRef = doc(db, "users", uid);
  const privateRef = doc(db, "users", uid, "private", "profile");

  const email = sanitizeEmail(user.email);
  const gmailVerified = Boolean(email && user.emailVerified);
  const authPhone = sanitizePhone(user.phoneNumber);

  const [pubSnap, privSnap] = await Promise.all([
    getDoc(publicRef).catch((err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)),
    getDoc(privateRef).catch((err) =>
      handleFirestoreError(err, OperationType.GET, `users/${uid}/private/profile`),
    ),
  ]);

  const existingPhone = privSnap.exists()
    ? sanitizePhone(String(privSnap.data().phoneNumber ?? ""))
    : "";
  const existingStoreName = privSnap.exists()
    ? clampString(String(privSnap.data().storeName ?? ""), PROFILE_CONSTRAINTS.STORE_NAME_MAX)
    : "";

  const desiredPhone = sanitizePhone(
    patch.phoneNumber !== undefined ? patch.phoneNumber : authPhone || existingPhone,
  );
  // Server rules strictly enforce phoneVerified matches auth token phone_number
  const phoneVerified = Boolean(desiredPhone && authPhone && desiredPhone === authPhone);

  const displayName = clampString(
    user.displayName || (email ? email.split("@")[0] : "") || "Store Owner",
    PROFILE_CONSTRAINTS.DISPLAY_NAME_MAX,
  );
  const photoURL = clampString(user.photoURL, PROFILE_CONSTRAINTS.PHOTO_URL_MAX);
  const storeName = clampString(
    patch.storeName ?? (existingStoreName || "ShelfPulse Grocery Store"),
    PROFILE_CONSTRAINTS.STORE_NAME_MAX,
  );

  if (!pubSnap.exists() || !privSnap.exists()) {
    try {
      const batch = writeBatch(db);
      const publicPayload: Record<string, unknown> = {
        uid,
        displayName,
        createdAt: pubSnap.exists() ? pubSnap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) {
        publicPayload.photoURL = photoURL;
      }

      if (!pubSnap.exists()) {
        batch.set(publicRef, publicPayload);
      } else {
        const updatePub: Record<string, unknown> = {
          displayName,
          updatedAt: serverTimestamp(),
        };
        if (photoURL) updatePub.photoURL = photoURL;
        batch.update(publicRef, updatePub);
      }

      const privatePayload = {
        uid,
        email,
        gmailVerified,
        phoneNumber: desiredPhone,
        phoneVerified,
        storeName,
        updatedAt: serverTimestamp(),
      };

      if (!privSnap.exists()) {
        batch.set(privateRef, privatePayload);
      } else {
        batch.update(privateRef, {
          email,
          gmailVerified,
          phoneNumber: desiredPhone,
          phoneVerified,
          storeName,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  } else {
    try {
      const pubUpdate: Record<string, unknown> = {
        displayName,
        updatedAt: serverTimestamp(),
      };
      if (photoURL) pubUpdate.photoURL = photoURL;
      await updateDoc(publicRef, pubUpdate);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }

    try {
      await updateDoc(privateRef, {
        email,
        gmailVerified,
        phoneNumber: desiredPhone,
        phoneVerified,
        storeName,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/profile`);
    }
  }

  return {
    uid,
    displayName,
    photoURL: photoURL || undefined,
    email,
    gmailVerified,
    phoneNumber: desiredPhone,
    phoneVerified,
    storeName,
  };
}
