import { FileSpreadsheet, Layers, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/shared/BrandLogo";

const ENTERPRISE_PILLARS = [
  {
    icon: Layers,
    title: "Katalog & Struktur Anggaran",
    description: "Standarisasi item barang, jasa rekanan, dan komponen biaya.",
  },
  {
    icon: FileSpreadsheet,
    title: "Dokumen RAB & Kontrol Revisi",
    description: "Snapshot harga terkunci dengan rekam jejak versi dokumen.",
  },
  {
    icon: ShieldCheck,
    title: "Monitoring Realisasi Biaya",
    description: "Pemantauan serapan pagu anggaran antar unit secara akurat.",
  },
];

/**
 * Left 45% architectural blueprint, 3D isometric wireframe, and budget grid showcase panel.
 */
export function LoginVisualPanel() {
  return (
    <aside className="relative hidden lg:flex lg:w-[45%] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#071738] via-[#0c2960] to-[#1a4eb8] p-8 xl:p-11 text-white select-none">
      {/* Subtle Architectural Blueprint Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(147, 197, 253, 0.11) 1px, transparent 1px), linear-gradient(to bottom, rgba(147, 197, 253, 0.11) 1px, transparent 1px)",
          backgroundSize: "36px 36px",
        }}
      />

      {/* Ambient Royal Blue Depth Accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-blue-400/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-sky-300/15 blur-3xl"
      />

      {/* Top Brand Header */}
      <div className="relative z-10 flex items-center gap-3">
        <BrandLogo className="h-10 w-10 shadow-lg" />
        <div className="leading-tight">
          <p className="text-base font-bold tracking-tight text-white">RAB Management System</p>
          <p className="text-xs font-medium text-blue-200/80">Enterprise Cost Control Platform</p>
        </div>
      </div>

      {/* Centerpiece: Isometric Architectural & Budget Planning Graphic */}
      <div className="relative z-10 my-auto py-4 space-y-6">
        <div className="relative mx-auto w-full max-w-[390px] rounded-2xl border border-white/15 bg-white/[0.05] p-5 backdrop-blur-md shadow-[0_24px_48px_-16px_rgba(3,10,28,0.55)]">
          <svg
            viewBox="0 0 380 220"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-auto"
            aria-hidden="true"
          >
            {/* Coordinate Blueprint Axes */}
            <line x1="20" y1="196" x2="360" y2="196" stroke="#93c5fd" strokeOpacity="0.28" strokeWidth="1" />
            <line x1="28" y1="20" x2="28" y2="204" stroke="#93c5fd" strokeOpacity="0.28" strokeWidth="1" />
            <path d="M28 152H352" stroke="#60a5fa" strokeOpacity="0.16" strokeDasharray="4 4" />
            <path d="M28 104H352" stroke="#60a5fa" strokeOpacity="0.16" strokeDasharray="4 4" />
            <path d="M28 56H352" stroke="#60a5fa" strokeOpacity="0.16" strokeDasharray="4 4" />

            {/* Left 3D Isometric Architectural Tower / Office Volume */}
            {/* Top Isometric Roof */}
            <polygon
              points="118,34 176,62 118,90 60,62"
              fill="#3b82f6"
              fillOpacity="0.28"
              stroke="#bfdbfe"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Left Extruded Face */}
            <polygon
              points="60,62 118,90 118,184 60,156"
              fill="#1d4ed8"
              fillOpacity="0.42"
              stroke="#93c5fd"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            {/* Right Extruded Face */}
            <polygon
              points="118,90 176,62 176,156 118,184"
              fill="#0f2b5c"
              fillOpacity="0.58"
              stroke="#93c5fd"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            {/* Architectural Floorplates / Elevation Grids */}
            <path
              d="M60 94L118 122L176 94M60 126L118 154L176 126"
              stroke="#93c5fd"
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
            {/* Secondary Annex Volume */}
            <polygon
              points="182,110 226,130 182,150 138,130"
              fill="#60a5fa"
              fillOpacity="0.24"
              stroke="#dbeafe"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <polygon
              points="138,130 182,150 182,190 138,170"
              fill="#1e40af"
              fillOpacity="0.55"
              stroke="#93c5fd"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <polygon
              points="182,150 226,130 226,170 182,190"
              fill="#0a1f47"
              fillOpacity="0.65"
              stroke="#93c5fd"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />

            {/* Budget Allocation & Variance Bars (Right Side Blueprint Panel) */}
            <rect
              x="248"
              y="42"
              width="104"
              height="140"
              rx="10"
              fill="#0a1f47"
              fillOpacity="0.52"
              stroke="#93c5fd"
              strokeOpacity="0.32"
              strokeWidth="1.2"
            />
            {/* Abstract Cost Distribution Bars */}
            <rect x="262" y="60" width="52" height="7" rx="3.5" fill="#93c5fd" fillOpacity="0.35" />
            <rect x="262" y="80" width="76" height="10" rx="5" fill="#2563eb" fillOpacity="0.85" />
            <rect x="262" y="80" width="54" height="10" rx="5" fill="#60a5fa" />

            <rect x="262" y="102" width="76" height="10" rx="5" fill="#2563eb" fillOpacity="0.55" />
            <rect x="262" y="102" width="64" height="10" rx="5" fill="#93c5fd" />

            <rect x="262" y="124" width="76" height="10" rx="5" fill="#2563eb" fillOpacity="0.45" />
            <rect x="262" y="124" width="42" height="10" rx="5" fill="#f59e0b" />

            {/* Proportional Cost Curve */}
            <path
              d="M262 164L282 156L302 160L322 146L338 148"
              stroke="#f59e0b"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="282" cy="156" r="2.5" fill="#f59e0b" />
            <circle cx="322" cy="146" r="2.5" fill="#ffffff" />

            {/* Blueprint Dimension Markers */}
            <circle cx="118" cy="34" r="3" fill="#f59e0b" />
            <circle cx="118" cy="184" r="2.5" fill="#ffffff" />
            <circle cx="182" cy="110" r="2.5" fill="#93c5fd" />
          </svg>
        </div>

        <div className="space-y-2.5">
          <h2 className="text-xl xl:text-2xl font-bold tracking-tight leading-snug text-white">
            Perencanaan &amp; Pengendalian Anggaran Proyek Terintegrasi
          </h2>
          <p className="text-xs xl:text-sm leading-relaxed text-blue-100/80">
            Platform internal perusahaan untuk penyusunan RAB, pengelolaan katalog pengadaan, dan
            audit realisasi anggaran secara terukur.
          </p>
        </div>

        {/* Structured Feature Pillars */}
        <div className="space-y-2.5">
          {ENTERPRISE_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 backdrop-blur-sm"
              >
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-500/25 border border-blue-300/25 text-blue-100">
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">{item.title}</p>
                  <p className="text-[11px] text-blue-100/75 leading-snug">{item.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Legal / System Note */}
      <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-4 text-[11px] text-blue-200/75">
        <span>© 2026 RAB Management System</span>
        <span>Internal Enterprise Portal</span>
      </div>
    </aside>
  );
}
