import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { motion, useMotionValue, useTransform, type MotionValue } from "motion/react";
import type { PackagingKind, Product } from "@/types/inventory";
import { cn } from "@/lib/utils";

export type PackMode = "studio" | "photos";

interface PackModeContextValue {
  packMode: PackMode;
  setPackMode: (next: PackMode) => void;
}

const PackModeContext = createContext<PackModeContextValue>({
  packMode: "photos",
  setPackMode: () => {},
});

export function PackModeProvider({ children }: { children: ReactNode }) {
  const [packMode, setPackModeState] = useState<PackMode>(() => {
    try {
      const saved = window.localStorage.getItem("shelfpulse_pack_mode_v2");
      return saved === "studio" ? "studio" : "photos";
    } catch {
      return "photos";
    }
  });

  const setPackMode = (next: PackMode) => {
    setPackModeState(next);
    try {
      window.localStorage.setItem("shelfpulse_pack_mode_v2", next);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <PackModeContext.Provider value={{ packMode, setPackMode }}>
      {children}
    </PackModeContext.Provider>
  );
}

export function usePackMode(): PackModeContextValue {
  return useContext(PackModeContext);
}

type RGB = [number, number, number];
const hexRgb = (h: string): RGB => {
  const clean = h.replace("#", "");
  if (clean.length !== 6) return [240, 238, 232];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
};
const mixRgb = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const css = (c: RGB, k = 1, a = 1) =>
  `rgba(${[0, 1, 2]
    .map((i) => Math.round(Math.min(255, Math.max(0, c[i] * k))))
    .join(",")},${a})`;
const WHITE: RGB = [255, 255, 255];
const lum = (c: RGB) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;

type Box = { x: number; y: number; w: number; h: number };
type Shape = {
  body: string;
  box: Box;
  print: Box & { paper?: boolean };
  fill?: number;
  cap: (id: string) => ReactNode;
};

const rr = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`;

const ridges = (x: number, y: number, w: number, h: number, step = 2.4) =>
  Array.from({ length: Math.floor(w / step) }, (_, i) => (
    <line
      key={i}
      x1={x + 1 + i * step}
      y1={y + 1.5}
      x2={x + 1 + i * step}
      y2={y + h - 1.5}
      stroke="#000"
      strokeOpacity={i % 2 ? 0.14 : 0.06}
      strokeWidth="1"
    />
  ));

const SHAPES: Record<PackagingKind, Shape> = {
  bottle: {
    body: "M62 118 Q62 88 86 82 L86 64 H114 L114 82 Q138 88 138 118 L141 268 Q141 286 122 286 H78 Q59 286 59 268 Z",
    box: { x: 59, y: 64, w: 82, h: 222 },
    print: { x: 59, y: 146, w: 82, h: 98, paper: true },
    fill: 112,
    cap: (id) => (
      <>
        <path d={rr(80, 42, 40, 26, 4)} fill={`url(#${id}-cap)`} />
        <g>{ridges(80, 44, 40, 22, 2.2)}</g>
        <path d={rr(80, 42, 40, 26, 4)} fill={`url(#${id}-capv)`} />
        <path d="M82 43.5 H118" stroke="#fff" strokeOpacity="0.45" strokeWidth="1" />
        <rect x="81" y="68" width="38" height="3" fill="#000" opacity="0.2" />
      </>
    ),
  },
  jar: {
    body: "M46 184 Q46 164 68 160 L132 160 Q154 164 154 184 V270 Q154 286 138 286 H62 Q46 286 46 270 Z",
    box: { x: 46, y: 160, w: 108, h: 126 },
    print: { x: 46, y: 196, w: 108, h: 66, paper: true },
    fill: 178,
    cap: (id) => (
      <>
        <path d={rr(54, 134, 92, 28, 5)} fill={`url(#${id}-cap)`} />
        <g>{ridges(54, 138, 92, 20, 2.4)}</g>
        <path d={rr(54, 134, 92, 28, 5)} fill={`url(#${id}-capv)`} />
        <path d="M60 135.5 H140" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.2" />
        <rect x="56" y="160" width="88" height="3" fill="#000" opacity="0.2" />
      </>
    ),
  },
  carton: {
    body: "M56 106 L74 74 H126 L144 106 V278 Q144 286 136 286 H64 Q56 286 56 278 Z",
    box: { x: 56, y: 74, w: 88, h: 212 },
    print: { x: 56, y: 132, w: 88, h: 112 },
    cap: (id) => (
      <>
        {/* Top gable fold */}
        <path d="M56 106 L100 94 L144 106" fill="none" stroke="#000" strokeOpacity="0.12" strokeWidth="1.2" />
        <path d="M68 74 H132 V86 H68 Z" fill={`url(#${id}-body)`} />
        <line x1="68" y1="78" x2="132" y2="78" stroke="#000" strokeOpacity="0.12" strokeWidth="1" />
        {/* Pour spout cap */}
        <ellipse cx="118" cy="96" rx="11" ry="4.5" fill={`url(#${id}-cap)`} />
        <path d={rr(108, 84, 20, 12, 3)} fill={`url(#${id}-cap)`} />
        <path d={rr(108, 84, 20, 12, 3)} fill={`url(#${id}-capv)`} />
      </>
    ),
  },
  tub: {
    body: "M42 184 H158 L146 276 Q145 286 135 286 H65 Q55 286 54 276 Z",
    box: { x: 42, y: 184, w: 116, h: 102 },
    print: { x: 46, y: 204, w: 108, h: 58 },
    cap: (id) => (
      <>
        <path d={rr(36, 166, 128, 20, 5)} fill={`url(#${id}-cap)`} />
        <path d={rr(36, 166, 128, 20, 5)} fill={`url(#${id}-capv)`} />
        <path d="M40 167.5 H160" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.2" />
        <rect x="42" y="185" width="116" height="3.5" fill="#000" opacity="0.18" />
      </>
    ),
  },
  can: {
    body: "M58 92 H142 V276 Q142 286 132 286 H68 Q58 286 58 276 Z",
    box: { x: 58, y: 92, w: 84, h: 194 },
    print: { x: 58, y: 132, w: 84, h: 114, paper: true },
    cap: (id) => (
      <>
        <path d={rr(54, 72, 92, 22, 5)} fill={`url(#${id}-cap)`} />
        <path d={rr(54, 72, 92, 22, 5)} fill={`url(#${id}-capv)`} />
        <path d="M58 73.5 H142" stroke="#fff" strokeOpacity="0.65" strokeWidth="1.2" />
        <rect x="58" y="280" width="84" height="5" rx="2" fill="#000" opacity="0.16" />
      </>
    ),
  },
  pouch: {
    body: "M48 76 H152 L162 272 Q162 286 146 286 H54 Q38 286 38 272 Z",
    box: { x: 38, y: 76, w: 124, h: 210 },
    print: { x: 46, y: 128, w: 108, h: 114, paper: true },
    cap: (id) => (
      <>
        {/* Heat-sealed zip pouch top */}
        <path d="M48 64 H152 V82 H48 Z" fill={`url(#${id}-body)`} />
        <line x1="50" y1="74" x2="150" y2="74" stroke="#000" strokeOpacity="0.18" strokeWidth="1.4" />
        <line x1="50" y1="80" x2="150" y2="80" stroke="#000" strokeOpacity="0.1" strokeWidth="1" />
        <path d="M48 70 L53 72 L48 74" fill="#f3f1ed" />
        <path d="M152 70 L147 72 L152 74" fill="#f3f1ed" />
      </>
    ),
  },
  box: {
    body: rr(48, 72, 104, 214, 5),
    box: { x: 48, y: 72, w: 104, h: 214 },
    print: { x: 52, y: 118, w: 96, h: 116, paper: true },
    cap: () => (
      <>
        <line x1="48" y1="90" x2="152" y2="90" stroke="#000" strokeOpacity="0.14" strokeWidth="1" />
        <path d="M52 73.5 H148" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.2" />
        <rect x="48" y="280" width="104" height="6" rx="2" fill="#000" opacity="0.12" />
      </>
    ),
  },
  tin: {
    body: rr(52, 114, 96, 172, 8),
    box: { x: 52, y: 114, w: 96, h: 172 },
    print: { x: 52, y: 152, w: 96, h: 98, paper: true },
    cap: (id) => (
      <>
        <path d={rr(48, 92, 104, 28, 6)} fill={`url(#${id}-cap)`} />
        <path d={rr(48, 92, 104, 28, 6)} fill={`url(#${id}-capv)`} />
        <path d="M54 94 H146" stroke="#fff" strokeOpacity="0.65" strokeWidth="1.2" />
        <rect x="52" y="119" width="96" height="3" fill="#000" opacity="0.22" />
      </>
    ),
  },
};

const EXTENT: Record<PackagingKind, { top: number; w: number }> = {
  bottle: { top: 42, w: 84 },
  jar: { top: 134, w: 110 },
  carton: { top: 74, w: 90 },
  tub: { top: 166, w: 128 },
  can: { top: 72, w: 92 },
  pouch: { top: 64, w: 124 },
  box: { top: 72, w: 104 },
  tin: { top: 92, w: 104 },
};

export function pageZoomForKind(k: PackagingKind): number {
  return Math.min(1.65, 252 / (290 - EXTENT[k].top), 182 / EXTENT[k].w);
}

interface ProductArtworkProps {
  product: Product;
  spin?: MotionValue<number>;
  className?: string;
  forceSvg?: boolean;
}

export function ProductArtwork({
  product,
  spin,
  className,
  forceSvg,
}: ProductArtworkProps) {
  const { packMode } = usePackMode();
  const [imgFailed, setImgFailed] = useState(false);
  const id = "sp" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const fallbackSpin = useMotionValue(0);

  const effectiveStudio = forceSvg !== undefined ? forceSvg : packMode === "studio";
  const showPhoto = Boolean(product.imageUrl && !imgFailed && !effectiveStudio);

  const s = SHAPES[product.packagingKind] ?? SHAPES.box;
  const c = hexRgb(product.color);
  const k = hexRgb(product.capColor);
  const lab = hexRgb(product.labelColor);
  const a = product.glass ? (lum(c) > 200 ? 0.3 : 0.8) : 1;
  const liq = hexRgb(product.liquidColor ?? product.color);
  const { print: P, box: B } = s;
  const period = P.w * 2.5;
  const x = useTransform(spin ?? fallbackSpin, (v) => -((((v * period) % period) + period) % period));

  if (showPhoto) {
    return (
      <div className={cn("relative flex h-full w-full items-end justify-center pb-1.5", className)}>
        <div
          aria-hidden
          className="absolute bottom-[1.5%] left-1/2 h-3 w-[68%] -translate-x-1/2 rounded-full bg-black/20 blur-[5px]"
        />
        <div className="relative z-10 flex h-[88%] w-[90%] items-end justify-center overflow-hidden rounded-xl bg-[#f3f1ed] shadow-[0_8px_22px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.06]">
          <img
            src={product.imageUrl}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        </div>
      </div>
    );
  }

  const brandText = (product.brand || "STORE").toUpperCase().slice(0, 14);
  const nameSize = Math.min(11.2, P.w * 0.125, (P.w * 1.15) / Math.max(4, product.shortName.length));
  const subSize = Math.min(7.2, P.w * 0.082, (P.w * 1.25) / Math.max(4, (product.subLabel ?? "").length));
  const bandH = Math.max(5, P.h * 0.065);
  const ruleW = P.w * 0.54;
  const cx = P.x + P.w / 2;
  const barcodeY = P.y + P.h * 0.905;
  const barcodeW = P.w * 0.38;
  const barcodeX = cx - barcodeW / 2;
  const barcodePattern = [1.1, 0.6, 1.5, 0.7, 0.9, 1.6, 0.6, 1.1, 0.8, 1.4, 0.6, 1.0];

  const printArt = (dx: number) => (
    <g transform={`translate(${dx} 0)`}>
      {P.paper && <rect x={P.x} y={P.y} width={P.w} height={P.h} fill={css(lab)} />}
      {/* Crisp retail accent band */}
      <rect x={P.x} y={P.y} width={P.w} height={bandH} fill={product.capColor} opacity="0.92" />
      {/* Thin framing border inside label */}
      <rect
        x={P.x + 3.5}
        y={P.y + bandH + 3.5}
        width={P.w - 7}
        height={P.h - bandH - 7}
        fill="none"
        stroke={product.inkColor}
        strokeOpacity="0.14"
        strokeWidth="0.6"
        rx="1.5"
      />
      <text
        x={cx}
        y={P.y + P.h * 0.24}
        fill={product.inkColor}
        fontSize={Math.min(6.3, P.w * 0.07)}
        fontWeight="700"
        letterSpacing="1.35"
        textAnchor="middle"
      >
        {brandText}
      </text>
      <line
        x1={cx - ruleW / 2}
        y1={P.y + P.h * 0.31}
        x2={cx + ruleW / 2}
        y2={P.y + P.h * 0.31}
        stroke={product.inkColor}
        strokeOpacity="0.22"
        strokeWidth="0.7"
      />
      <text
        x={cx}
        y={P.y + P.h * 0.49}
        fill={product.inkColor}
        fontSize={nameSize}
        fontWeight="700"
        letterSpacing="-0.15"
        textAnchor="middle"
      >
        {product.shortName}
      </text>
      {product.subLabel && (
        <text
          x={cx}
          y={P.y + P.h * 0.64}
          fill={product.inkColor}
          fontSize={subSize}
          opacity="0.78"
          textAnchor="middle"
        >
          {product.subLabel}
        </text>
      )}
      <text
        x={cx}
        y={P.y + P.h * 0.8}
        fill={product.inkColor}
        opacity="0.68"
        fontSize={Math.min(6.1, P.w * 0.068)}
        fontWeight="600"
        letterSpacing="0.5"
        textAnchor="middle"
      >
        {product.packSize}
      </text>
      {/* Subtle studio barcode micro-detail */}
      <g opacity="0.22">
        {barcodePattern.map((bw, idx) => {
          const offset = (idx / barcodePattern.length) * barcodeW;
          return (
            <rect
              key={idx}
              x={barcodeX + offset}
              y={barcodeY}
              width={bw}
              height={Math.max(3.2, P.h * 0.042)}
              fill={product.inkColor}
            />
          );
        })}
      </g>
    </g>
  );

  return (
    <svg viewBox="0 0 200 300" className={className} aria-hidden overflow="visible">
      <defs>
        <linearGradient id={`${id}-body`} x1="0" x2="1">
          <stop offset="0" stopColor={css(c, 0.46, a)} />
          <stop offset="0.06" stopColor={css(c, 0.68, a)} />
          <stop offset="0.11" stopColor={css(c, 0.94, a)} />
          <stop offset="0.18" stopColor={css(mixRgb(c, WHITE, 0.18), 1, a)} />
          <stop offset="0.38" stopColor={css(c, 1.02, a)} />
          <stop offset="0.58" stopColor={css(c, 0.92, a)} />
          <stop offset="0.78" stopColor={css(c, 0.78, a)} />
          <stop offset="0.91" stopColor={css(c, 0.6, a)} />
          <stop offset="0.96" stopColor={css(mixRgb(c, WHITE, 0.14), 0.9, a)} />
          <stop offset="1" stopColor={css(c, 0.5, a)} />
        </linearGradient>
        <linearGradient id={`${id}-cap`} x1="0" x2="1">
          <stop offset="0" stopColor={css(k, 0.42)} />
          <stop offset="0.12" stopColor={css(k, 0.72)} />
          <stop offset="0.24" stopColor={css(mixRgb(k, WHITE, 0.52))} />
          <stop offset="0.34" stopColor={css(k, 1.02)} />
          <stop offset="0.62" stopColor={css(k, 0.86)} />
          <stop offset="0.86" stopColor={css(k, 0.62)} />
          <stop offset="1" stopColor={css(k, 0.42)} />
        </linearGradient>
        <linearGradient id={`${id}-capv`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.3" />
          <stop offset="0.2" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.18" />
        </linearGradient>
        <linearGradient id={`${id}-shade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.14" />
          <stop offset="0.18" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.85" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id={`${id}-wrap`} x1="0" x2="1">
          <stop offset="0" stopColor={css(c, 0.42)} stopOpacity="1" />
          <stop offset="0.14" stopColor={css(c, 0.42)} stopOpacity="0" />
          <stop offset="0.86" stopColor={css(c, 0.42)} stopOpacity="0" />
          <stop offset="1" stopColor={css(c, 0.42)} stopOpacity="1" />
        </linearGradient>
        <linearGradient id={`${id}-liquid`} x1="0" x2="1">
          <stop offset="0" stopColor={css(liq, 0.72)} />
          <stop offset="0.3" stopColor={css(liq, 1)} />
          <stop offset="0.7" stopColor={css(liq, 0.92)} />
          <stop offset="1" stopColor={css(liq, 0.72)} />
        </linearGradient>
        <filter id={`${id}-soft`} x="-50%" y="-10%" width="200%" height="120%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
        <clipPath id={`${id}-clip`}>
          <path d={s.body} />
        </clipPath>
        <radialGradient id={`${id}-floor`}>
          <stop offset="0" stopColor="#000" stopOpacity="0.28" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="100" cy="287" rx={B.w * 0.7} ry="6" fill={`url(#${id}-floor)`} />
      <ellipse cx="100" cy="286.3" rx={B.w * 0.47} ry="1.5" fill="#000" opacity="0.34" />

      <path d={s.body} fill={`url(#${id}-body)`} />
      <g clipPath={`url(#${id}-clip)`}>
        {product.glass && s.fill !== undefined && (
          <>
            <rect
              x={B.x + 3}
              y={s.fill}
              width={B.w - 6}
              height={286 - s.fill - 8}
              fill={`url(#${id}-liquid)`}
              opacity="0.78"
            />
            <rect x={B.x + 3} y={s.fill} width={B.w - 6} height="1.6" fill="#fff" opacity="0.45" />
            <rect x={B.x} y="274" width={B.w} height="12" fill={css(c, 0.5, 0.55)} />
            <path d={`M${B.x + 6} 275 H${B.x + B.w - 6}`} stroke="#fff" strokeOpacity="0.48" strokeWidth="0.8" />
          </>
        )}
        <motion.g style={{ x }}>
          {printArt(0)}
          {printArt(period)}
        </motion.g>
        <rect x={B.x} y={P.y - 2} width={B.w} height={P.h + 4} fill={`url(#${id}-wrap)`} opacity="0.44" />
        <rect x={B.x} y={B.y} width={B.w} height={B.h} fill={`url(#${id}-shade)`} />
        <rect
          x={B.x + B.w * 0.07}
          y={B.y + 4}
          width={B.w * 0.11}
          height={B.h - 8}
          rx="3"
          fill="#fff"
          opacity={lum(c) > 200 ? 0.42 : 0.28}
          filter={`url(#${id}-soft)`}
        />
        <rect
          x={B.x + B.w * 0.11}
          y={B.y + 6}
          width={B.w * 0.028}
          height={B.h - 12}
          rx="1"
          fill="#fff"
          opacity="0.8"
        />
        <rect
          x={B.x + B.w * 0.86}
          y={B.y + 8}
          width={B.w * 0.025}
          height={B.h - 16}
          rx="1"
          fill="#fff"
          opacity="0.28"
        />
      </g>
      <path d={s.body} fill="none" stroke={css(c, 0.46, 0.45)} strokeWidth="0.7" />
      {s.cap(id)}
    </svg>
  );
}
