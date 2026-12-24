import "dotenv/config";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import express, { type Request, type Response } from "express";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

function getRazorpayCredentials(): { keyId: string; keySecret: string } | null {
  const keyId = (process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  if (
    !keyId ||
    !keySecret ||
    keyId.includes("YOUR_RAZORPAY") ||
    keySecret.includes("YOUR_RAZORPAY")
  ) {
    return null;
  }
  return { keyId, keySecret };
}

function getRazorpayAuthHeader(keyId: string, keySecret: string): string {
  const token = Buffer.from(`${keyId}:${keySecret}`, "utf8").toString("base64");
  return `Basic ${token}`;
}

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== "string") return "";
  return input.replace(/[^\w\s.,:;@#()\-+/]/g, "").trim().slice(0, maxLen);
}

function parseAmountInr(value: unknown): number | null {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 1 || num > 500000) return null;
  return Math.round(num * 100) / 100;
}

const SAFE_QR_ID_RE = /^qr_[A-Za-z0-9]{6,32}$/;
const SAFE_ORDER_ID_RE = /^order_[A-Za-z0-9]{6,32}$/;
const SAFE_PAYMENT_ID_RE = /^pay_[A-Za-z0-9]{6,32}$/;
const SAFE_HEX_SIG_RE = /^[a-f0-9]{64}$/i;

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "64kb" }));

  // Check whether live Razorpay credentials are configured server-side
  app.get("/api/razorpay/status", (_req: Request, res: Response) => {
    const creds = getRazorpayCredentials();
    res.json({
      configured: Boolean(creds),
      mode: creds ? "razorpay_live" : "upi_direct",
    });
  });

  // Create a dynamic single-use Razorpay UPI QR Code
  app.post("/api/razorpay/create-qr", async (req: Request, res: Response) => {
    const creds = getRazorpayCredentials();
    if (!creds) {
      res.status(503).json({
        configured: false,
        mode: "upi_direct",
        error:
          "Razorpay API credentials are not configured on the server yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Secrets to enable live Razorpay QR verification.",
      });
      return;
    }

    const amountInr = parseAmountInr(req.body?.amountInr);
    if (amountInr === null) {
      res.status(400).json({ error: "Amount must be between ₹1 and ₹5,00,000." });
      return;
    }

    const description = sanitizeText(req.body?.description, 120) || "ShelfPulse Store Payment";
    const receiptRef = sanitizeText(req.body?.receiptRef, 40) || `SP-${Date.now()}`;
    const customerName = sanitizeText(req.body?.customerName, 80) || "Walk-in Customer";
    const amountPaise = Math.round(amountInr * 100);
    const closeBy = Math.floor(Date.now() / 1000) + 15 * 60; // 15 minutes

    try {
      const response = await fetch(`${RAZORPAY_API_BASE}/payments/qr_codes`, {
        method: "POST",
        headers: {
          Authorization: getRazorpayAuthHeader(creds.keyId, creds.keySecret),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: "upi_qr",
          name: "ShelfPulse",
          usage: "single_use",
          fixed_amount: true,
          payment_amount: amountPaise,
          description,
          close_by: closeBy,
          notes: {
            receipt_ref: receiptRef,
            customer_name: customerName,
          },
        }),
      });

      const data = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        const errObj = data.error as { description?: string } | undefined;
        res.status(response.status).json({
          error: errObj?.description || "Could not generate Razorpay QR code.",
        });
        return;
      }

      res.json({
        configured: true,
        mode: "razorpay_live",
        qrId: String(data.id ?? ""),
        imageUrl: typeof data.image_url === "string" ? data.image_url : "",
        status: String(data.status ?? "active"),
        amountInr,
        amountPaise,
        closeBy,
        receiptRef,
      });
    } catch {
      res.status(502).json({ error: "Network error communicating with Razorpay." });
    }
  });

  // Poll Razorpay QR payment status
  app.get("/api/razorpay/qr-status/:qrId", async (req: Request, res: Response) => {
    const creds = getRazorpayCredentials();
    if (!creds) {
      res.status(503).json({ configured: false, error: "Razorpay not configured." });
      return;
    }

    const qrId = String(req.params.qrId || "");
    if (!SAFE_QR_ID_RE.test(qrId)) {
      res.status(400).json({ error: "Invalid QR code identifier." });
      return;
    }

    try {
      const response = await fetch(`${RAZORPAY_API_BASE}/payments/qr_codes/${encodeURIComponent(qrId)}`, {
        headers: {
          Authorization: getRazorpayAuthHeader(creds.keyId, creds.keySecret),
        },
      });
      const data = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        const errObj = data.error as { description?: string } | undefined;
        res.status(response.status).json({
          error: errObj?.description || "Failed to fetch QR payment status.",
        });
        return;
      }

      const paymentsCount = Number(data.payments_count_received ?? 0);
      const amountReceivedPaise = Number(data.payments_amount_received ?? 0);
      const status = String(data.status ?? "active");
      const paid = paymentsCount > 0 && amountReceivedPaise > 0;

      res.json({
        qrId,
        status,
        paid,
        paymentsCount,
        amountReceivedInr: amountReceivedPaise / 100,
      });
    } catch {
      res.status(502).json({ error: "Network error checking Razorpay QR status." });
    }
  });

  // Create a Razorpay Order for standard Checkout modal
  app.post("/api/razorpay/create-order", async (req: Request, res: Response) => {
    const creds = getRazorpayCredentials();
    if (!creds) {
      res.status(503).json({
        configured: false,
        error: "Razorpay API credentials are not configured on the server yet.",
      });
      return;
    }

    const amountInr = parseAmountInr(req.body?.amountInr);
    if (amountInr === null) {
      res.status(400).json({ error: "Amount must be between ₹1 and ₹5,00,000." });
      return;
    }

    const receiptRef = sanitizeText(req.body?.receiptRef, 40) || `SP-${Date.now()}`;
    const description = sanitizeText(req.body?.description, 120) || "ShelfPulse Checkout";
    const amountPaise = Math.round(amountInr * 100);

    try {
      const response = await fetch(`${RAZORPAY_API_BASE}/orders`, {
        method: "POST",
        headers: {
          Authorization: getRazorpayAuthHeader(creds.keyId, creds.keySecret),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: "INR",
          receipt: receiptRef,
          notes: { description },
        }),
      });
      const data = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        const errObj = data.error as { description?: string } | undefined;
        res.status(response.status).json({
          error: errObj?.description || "Could not create Razorpay order.",
        });
        return;
      }

      // Note: key_id is the public checkout identifier; key_secret NEVER leaves the server
      res.json({
        orderId: String(data.id ?? ""),
        amountPaise,
        currency: "INR",
        keyId: creds.keyId,
      });
    } catch {
      res.status(502).json({ error: "Network error communicating with Razorpay." });
    }
  });

  // Verify Razorpay Checkout signature server-side
  app.post("/api/razorpay/verify-payment", (req: Request, res: Response) => {
    const creds = getRazorpayCredentials();
    if (!creds) {
      res.status(503).json({ verified: false, error: "Razorpay not configured." });
      return;
    }

    const orderId = String(req.body?.razorpay_order_id || "");
    const paymentId = String(req.body?.razorpay_payment_id || "");
    const signature = String(req.body?.razorpay_signature || "");

    if (
      !SAFE_ORDER_ID_RE.test(orderId) ||
      !SAFE_PAYMENT_ID_RE.test(paymentId) ||
      !SAFE_HEX_SIG_RE.test(signature)
    ) {
      res.status(400).json({ verified: false, error: "Invalid payment verification payload." });
      return;
    }

    const expected = crypto
      .createHmac("sha256", creds.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const sigBuf = Buffer.from(signature, "hex");
    const expBuf = Buffer.from(expected, "hex");
    const verified = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);

    if (!verified) {
      res.status(400).json({ verified: false, error: "Signature verification failed." });
      return;
    }

    res.json({ verified: true, orderId, paymentId });
  });

  // Mount Vite middleware in dev; serve built dist/ in production
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ShelfPulse server listening on http://localhost:${PORT}`);
  });
}

void startServer();
