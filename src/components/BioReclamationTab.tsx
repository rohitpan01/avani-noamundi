import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  Droplets,
  Filter,
  Leaf,
  Power,
  ShieldAlert,
  ShieldCheck,
  Sprout,
} from 'lucide-react';
import {
  calculateBioReclamation,
  calculateSlimeDamHydrology,
  calculateSlopeStability,
  type BioReclamationPrescription,
} from '../utils/complianceMath';

interface BioReclamationTabProps {
  slopeAngleDeg: number;
  areaHectares: number;
  onSlopeChange: (val: number) => void;
  onAreaChange: (val: number) => void;
  appliedBioPlan: BioReclamationPrescription | null;
  onApplyBioPlan: (plan: BioReclamationPrescription) => void;
  rainfallMmHr: number;
  dewateringPumpActive: boolean;
  siltTrapFlushed: boolean;
  onRainfallChange: (val: number) => void;
  onToggleDewateringPump: () => void;
  onFlushSiltTrap: () => void;
}

function formatOverflowTime(minutes: number | null): string {
  if (minutes === null) return 'Net Drawdown (Safe)';
  if (minutes >= 120) {
    const hrs = Math.floor(minutes / 60);
    const rem = minutes % 60;
    return `${hrs}h ${rem}m`;
  }
  return `${minutes} mins`;
}

export function BioReclamationTab({
  slopeAngleDeg,
  areaHectares,
  onSlopeChange,
  onAreaChange,
  appliedBioPlan,
  onApplyBioPlan,
  rainfallMmHr,
  dewateringPumpActive,
  siltTrapFlushed,
  onRainfallChange,
  onToggleDewateringPump,
  onFlushSiltTrap,
}: BioReclamationTabProps) {
  const slimeDam = calculateSlimeDamHydrology(
    rainfallMmHr,
    dewateringPumpActive,
    siltTrapFlushed
  );
  const prescription = calculateBioReclamation(slopeAngleDeg, areaHectares);
  const slopeStability = calculateSlopeStability(slopeAngleDeg, areaHectares);

  const isCurrentApplied =
    appliedBioPlan !== null &&
    appliedBioPlan.slopeAngleDeg === prescription.slopeAngleDeg &&
    appliedBioPlan.areaHectares === prescription.areaHectares;

  // Slime pond SVG geometry: crest at y=46 (0.0 m freeboard), floor at y=196 (3.0 m depth -> 50 px/m)
  const crestY = 46;
  const floorY = 196;
  const pxPerMeter = 50;
  const statutoryLineY = crestY + 1.5 * pxPerMeter; // y = 121 (1.5 m statutory margin)
  const waterSurfaceY = Math.min(
    floorY - 8,
    Math.max(crestY + 3, crestY + slimeDam.freeboardMeters * pxPerMeter)
  );
  const siltHeightPx = 4 + (slimeDam.garlandSiltPct / 100) * 18;
  const freeboardBreached = slimeDam.freeboardMeters < 1.5;

  const waterFillColor =
    slimeDam.status === 'Overflow Risk'
      ? '#B84A27'
      : slimeDam.status === 'Watch'
        ? '#7D6A43'
        : '#1E6B52';

  const waterTopStroke =
    slimeDam.status === 'Overflow Risk'
      ? '#DC2626'
      : slimeDam.status === 'Watch'
        ? '#D97706'
        : '#0F766E';

  // Live-tilting OB Dump Slope SVG geometry (15°–45°)
  const toeX = 370;
  const toeY = 194;
  const slopeLengthPx = 188;
  const angleRad = (slopeStability.slopeAngleDeg * Math.PI) / 180;
  const crestX = toeX - slopeLengthPx * Math.cos(angleRad);
  const slopeCrestY = toeY - slopeLengthPx * Math.sin(angleRad);
  const plateauStartX = 28;

  // Toe angle arc coordinates (radius 44 px)
  const arcRadius = 44;
  const arcStartX = toeX - arcRadius;
  const arcStartY = toeY;
  const arcEndX = toeX - arcRadius * Math.cos(angleRad);
  const arcEndY = toeY - arcRadius * Math.sin(angleRad);

  // Contour positions along slope face for vetiver grass tufts + roots
  const vetiverPositions = [0.16, 0.34, 0.52, 0.70, 0.86].map((t) => {
    const x = crestX + (toeX - crestX) * t;
    const y = slopeCrestY + (toeY - slopeCrestY) * t;
    return { x, y, t };
  });

  // Coir blanket offset normal into/above slope face (4px band)
  const normalX = Math.sin(angleRad);
  const normalY = -Math.cos(angleRad);
  const coirOuterCrestX = crestX + normalX * 4;
  const coirOuterCrestY = slopeCrestY + normalY * 4;
  const coirOuterToeX = toeX + normalX * 4;
  const coirOuterToeY = toeY + normalY * 4;

  const statusMeta =
    slimeDam.status === 'Overflow Risk'
      ? {
          color: 'text-[#B91C1C]',
          bg: 'bg-[#FEF2F2] border-[#FECACA]',
          Icon: AlertOctagon,
          label: 'Overflow Risk · Freeboard Below 1.5 m Floor',
        }
      : slimeDam.status === 'Watch'
        ? {
            color: 'text-[#B45309]',
            bg: 'bg-[#FFFBEB] border-[#FDE68A]',
            Icon: AlertTriangle,
            label: 'Watch · Elevated Turbidity / Silt Load',
          }
        : {
            color: 'text-[#1E6B52]',
            bg: 'bg-[#ECFDF5] border-[#A7F3D0]',
            Icon: CheckCircle2,
            label: 'Compliant · Zero-Liquid-Discharge Active',
          };

  const StatusIcon = statusMeta.Icon;

  return (
    <div className="space-y-6">
      {/* Top Section: Zero-Effluent Discharge Monitor */}
      <section
        aria-labelledby="zero-effluent-heading"
        className="bg-[#FFFDF9] border border-[#E5DEC9] rounded-[16px] p-6 shadow-[0_2px_10px_rgba(20,35,60,0.04)] space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[#EFE8D8]">
          <div>
            <h2
              id="zero-effluent-heading"
              className="font-serif text-xl font-bold text-[#14233C]"
            >
              Zero-Effluent Discharge Monitor
            </h2>
            <p className="text-xs text-[#6E6556] mt-0.5">
              Noamundi Slime Pond #1 &amp; Garland Check-Dam Network · Rational Runoff{' '}
              <span className="font-mono">Q = 0.72 · i · 18.5 ha</span>
            </p>
          </div>
          <span
            className={`text-xs font-semibold inline-flex items-center gap-1.5 ${statusMeta.color}`}
          >
            <StatusIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{statusMeta.label}</span>
          </span>
        </div>

        {/* Interactive Hydrology Controls + Animated Slime Pond Cross-Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between gap-4 bg-[#F6F1E7] border border-[#E5DEC9] rounded-[12px] p-4 sm:p-5">
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label
                    htmlFor="monsoon-rainfall-slider"
                    className="text-sm font-semibold text-[#14233C] inline-flex items-center gap-1.5"
                  >
                    <CloudRain className="w-4 h-4 text-[#1E6B52]" aria-hidden="true" />
                    <span>Monsoon Rainfall</span>
                  </label>
                  <span className="text-sm font-bold font-mono tabular-nums text-[#B84A27]">
                    {slimeDam.rainfallMmHr} mm/hr
                  </span>
                </div>
                <input
                  id="monsoon-rainfall-slider"
                  type="range"
                  min={0}
                  max={120}
                  step={1}
                  value={rainfallMmHr}
                  onChange={(e) => onRainfallChange(Number(e.target.value))}
                  className="w-full h-2 bg-[#E5DEC9] rounded-lg accent-[#B84A27] cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-mono text-[#6E6556] mt-1.5">
                  <span>0 (Dry)</span>
                  <span>24 (Moderate)</span>
                  <span>60 (Heavy)</span>
                  <span>120 mm/hr</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E5DEC9] text-xs">
                <div>
                  <span className="text-[#5C5446] block">Catchment Runoff (Q)</span>
                  <span className="font-mono font-bold tabular-nums text-[#14233C] text-sm">
                    {slimeDam.runoffM3Hr.toLocaleString()} m³/hr
                  </span>
                </div>
                <div>
                  <span className="text-[#5C5446] block">Projected Time to Crest</span>
                  <span
                    className={`font-mono font-bold tabular-nums text-sm ${
                      slimeDam.timeToOverflowMins !== null &&
                      slimeDam.timeToOverflowMins < 240
                        ? 'text-[#B91C1C]'
                        : 'text-[#1E6B52]'
                    }`}
                  >
                    {formatOverflowTime(slimeDam.timeToOverflowMins)}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={onToggleDewateringPump}
                aria-pressed={dewateringPumpActive}
                className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-[10px] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  dewateringPumpActive
                    ? 'bg-[#1E6B52] text-white hover:bg-[#175541]'
                    : 'bg-[#14233C] text-white hover:bg-[#1F3559]'
                }`}
              >
                <Power className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {dewateringPumpActive
                    ? 'Dewatering Pump Active'
                    : 'Activate Dewatering Pump'}
                </span>
              </button>

              <button
                type="button"
                onClick={onFlushSiltTrap}
                aria-pressed={siltTrapFlushed}
                className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-[10px] text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                  siltTrapFlushed
                    ? 'bg-[#ECFDF5] text-[#1E6B52] border-[#A7F3D0] hover:bg-[#D1FAE5]'
                    : 'bg-[#FFFDF9] text-[#B84A27] border-[#B84A27] hover:bg-[#FDF3EE]'
                }`}
              >
                <Filter className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {siltTrapFlushed ? 'Silt Trap #2 Flushed' : 'Flush Silt Trap #2'}
                </span>
              </button>
            </div>
          </div>

          {/* Animated SVG Slime Pond Cross-Section */}
          <div className="lg:col-span-7 bg-[#FAF7F0] border border-[#E5DEC9] rounded-[12px] p-4 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs">
              <span className="font-semibold text-[#14233C]">
                Slime Pond #1 Cross-Section · Water Level vs 1.5 m Statutory Freeboard
              </span>
              <span className="font-mono tabular-nums text-[#5C5446]">
                Net Inflow:{' '}
                <strong className="text-[#14233C]">
                  {slimeDam.netInflowM3Hr > 0
                    ? `+${slimeDam.netInflowM3Hr.toLocaleString()}`
                    : slimeDam.netInflowM3Hr.toLocaleString()}{' '}
                  m³/hr
                </strong>
              </span>
            </div>

            <svg
              viewBox="0 0 620 220"
              role="img"
              aria-label={`Slime Pond #1 cross-section showing ${slimeDam.freeboardMeters.toFixed(
                2
              )} m freeboard against 1.5 m statutory margin`}
              className="w-full h-auto max-h-[230px]"
            >
              <defs>
                <clipPath id="slime-basin-clip">
                  <polygon points={`112,${crestY} 500,${crestY} 456,${floorY} 156,${floorY}`} />
                </clipPath>
              </defs>

              {/* Subtle sky backdrop */}
              <rect x="0" y="0" width="620" height="220" rx="8" fill="#FAF7F0" />

              {/* Rain streaks when rainfall > 0 */}
              {slimeDam.rainfallMmHr > 0 ? (
                <g
                  stroke="#3B6E8C"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  opacity={Math.min(0.65, 0.14 + (slimeDam.rainfallMmHr / 120) * 0.5)}
                >
                  {[90, 145, 200, 255, 310, 365, 420, 475].map((rx, idx) => (
                    <line
                      key={rx}
                      x1={rx}
                      y1={10 + (idx % 2) * 6}
                      x2={rx - 7}
                      y2={28 + (idx % 2) * 6}
                    />
                  ))}
                </g>
              ) : null}

              {/* Crest Datum Reference (0.0 m) */}
              <line
                x1="112"
                y1={crestY}
                x2="500"
                y2={crestY}
                stroke="#9E9482"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <text
                x="306"
                y={crestY - 6}
                textAnchor="middle"
                fontSize="10"
                fontFamily="IBM Plex Mono, monospace"
                fill="#5C5446"
              >
                Dam Spill Crest (0.0 m Freeboard)
              </text>

              {/* Water body clipped to sloping basin */}
              <g clipPath="url(#slime-basin-clip)">
                <g
                  style={{
                    transform: `translateY(${waterSurfaceY}px)`,
                    transition: 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  <rect
                    x="100"
                    y="0"
                    width="420"
                    height={floorY + 20}
                    fill={waterFillColor}
                    fillOpacity="0.72"
                  />
                  {/* Subtle animated surface wave */}
                  <path
                    d="M 90 0 Q 130 -4 170 0 T 250 0 T 330 0 T 410 0 T 490 0 T 550 0 L 550 12 L 90 12 Z"
                    fill={waterFillColor}
                    fillOpacity="0.4"
                    className="animate-slime-wave"
                  />
                  <line
                    x1="100"
                    y1="0"
                    x2="520"
                    y2="0"
                    stroke={waterTopStroke}
                    strokeWidth="2.5"
                  />
                </g>

                {/* Accumulated iron-fines silt layer on pond floor */}
                <rect
                  x="140"
                  y={floorY - siltHeightPx}
                  width="332"
                  height={siltHeightPx + 4}
                  fill="#8C3D24"
                  fillOpacity="0.88"
                />
              </g>

              {/* Left & Right Compacted Lateritic Embankment Walls */}
              <polygon
                points={`14,${floorY} 54,${crestY} 112,${crestY} 156,${floorY}`}
                fill="#9A462B"
                stroke="#6E301B"
                strokeWidth="1.5"
              />
              <polygon
                points={`456,${floorY} 500,${crestY} 564,${crestY} 606,${floorY}`}
                fill="#9A462B"
                stroke="#6E301B"
                strokeWidth="1.5"
              />

              {/* Garland Drain & Silt Trap #2 Inlet (Left) */}
              <path
                d="M 18 38 L 106 46"
                stroke="#5C5446"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <text
                x="18"
                y="28"
                fontSize="10"
                fontWeight="600"
                fill="#14233C"
              >
                Garland Trap #2 ({slimeDam.garlandSiltPct}% silt)
              </text>

              {/* Return Dewatering Pump Pipe (Right) */}
              <path
                d="M 438 176 L 486 40 L 592 40"
                fill="none"
                stroke={dewateringPumpActive ? '#1E6B52' : '#9E9482'}
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx="438"
                cy="176"
                r="5"
                fill={dewateringPumpActive ? '#1E6B52' : '#6E6556'}
              />
              <text
                x="592"
                y="28"
                textAnchor="end"
                fontSize="10"
                fontWeight="600"
                fill={dewateringPumpActive ? '#1E6B52' : '#5C5446'}
              >
                {dewateringPumpActive
                  ? 'Pump Active (+5,200 m³/hr)'
                  : 'Return Pump Standby'}
              </text>

              {/* 1.5 m Statutory Freeboard Threshold Line */}
              <line
                x1="126"
                y1={statutoryLineY}
                x2="486"
                y2={statutoryLineY}
                stroke={freeboardBreached ? '#B91C1C' : '#B45309'}
                strokeWidth="1.75"
                strokeDasharray="6 4"
              />
              <rect
                x="132"
                y={statutoryLineY - 17}
                width="174"
                height="14"
                rx="3"
                fill="#FFFDF9"
                fillOpacity="0.92"
              />
              <text
                x="136"
                y={statutoryLineY - 6.5}
                fontSize="9.5"
                fontWeight="700"
                fontFamily="IBM Plex Mono, monospace"
                fill={freeboardBreached ? '#B91C1C' : '#92400E'}
              >
                1.50 m Statutory Freeboard
              </text>

              {/* Live Freeboard Vertical Dimension Readout */}
              <line
                x1="396"
                y1={crestY}
                x2="396"
                y2={waterSurfaceY}
                stroke={freeboardBreached ? '#B91C1C' : '#14233C'}
                strokeWidth="1.5"
              />
              <line
                x1="390"
                y1={crestY}
                x2="402"
                y2={crestY}
                stroke={freeboardBreached ? '#B91C1C' : '#14233C'}
                strokeWidth="1.5"
              />
              <line
                x1="390"
                y1={waterSurfaceY}
                x2="402"
                y2={waterSurfaceY}
                stroke={freeboardBreached ? '#B91C1C' : '#14233C'}
                strokeWidth="1.5"
              />
              <rect
                x="338"
                y={Math.max(crestY + 4, (crestY + waterSurfaceY) / 2 - 9)}
                width="116"
                height="18"
                rx="4"
                fill="#FFFDF9"
                stroke={freeboardBreached ? '#FECACA' : '#E5DEC9'}
              />
              <text
                x="396"
                y={Math.max(crestY + 16, (crestY + waterSurfaceY) / 2 + 3.5)}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fontFamily="IBM Plex Mono, monospace"
                fill={freeboardBreached ? '#B91C1C' : '#14233C'}
              >
                {slimeDam.freeboardMeters.toFixed(2)} m freeboard
              </text>

              {/* Foundation Baseline */}
              <line
                x1="10"
                y1={floorY}
                x2="610"
                y2={floorY}
                stroke="#5C5446"
                strokeWidth="1.5"
              />
              <text
                x="306"
                y="212"
                textAnchor="middle"
                fontSize="10"
                fill="#6E6556"
              >
                Settled Iron-Fines Layer ({slimeDam.garlandSiltPct}% trap load) · Check-Dam Outlet: {slimeDam.checkDamTurbidityNtu} NTU
              </text>
            </svg>
          </div>
        </div>

        {/* Live 4-Card Telemetry Grid (replaces static ZERO_EFFLUENT_METRICS) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div
            className={`border rounded-[12px] p-4 ${
              freeboardBreached
                ? 'bg-[#FEF2F2] border-[#FECACA]'
                : 'bg-[#F6F1E7] border-[#E5DEC9]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#5C5446]">
                Slime Dam Freeboard
              </span>
              <Droplets
                className={`w-4 h-4 ${
                  freeboardBreached ? 'text-[#B91C1C]' : 'text-[#1E6B52]'
                }`}
                aria-hidden="true"
              />
            </div>
            <p
              className={`font-serif text-2xl font-bold tabular-nums mt-1.5 ${
                freeboardBreached ? 'text-[#B91C1C]' : 'text-[#14233C]'
              }`}
            >
              {slimeDam.freeboardMeters.toFixed(2)} m
            </p>
            <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-[#E5DEC9] text-xs">
              <span className="text-[#6E6556]">Floor: &gt;= 1.50 m</span>
              <span
                className={`font-semibold whitespace-nowrap ${
                  freeboardBreached
                    ? 'text-[#B91C1C]'
                    : slimeDam.freeboardMeters < 1.8
                      ? 'text-[#B45309]'
                      : 'text-[#1E6B52]'
                }`}
              >
                {freeboardBreached ? 'Overflow Risk' : 'Safe Margin'}
              </span>
            </div>
          </div>

          <div
            className={`border rounded-[12px] p-4 ${
              slimeDam.checkDamTurbidityNtu > 25
                ? 'bg-[#FFFBEB] border-[#FDE68A]'
                : 'bg-[#F6F1E7] border-[#E5DEC9]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#5C5446]">
                Check-Dam Turbidity
              </span>
              <Droplets
                className={`w-4 h-4 ${
                  slimeDam.checkDamTurbidityNtu > 25
                    ? 'text-[#B45309]'
                    : 'text-[#1E6B52]'
                }`}
                aria-hidden="true"
              />
            </div>
            <p className="font-serif text-2xl font-bold tabular-nums text-[#14233C] mt-1.5">
              {slimeDam.checkDamTurbidityNtu} NTU
            </p>
            <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-[#E5DEC9] text-xs">
              <span className="text-[#6E6556]">IBM Limit: &lt;= 25 NTU</span>
              <span
                className={`font-semibold whitespace-nowrap ${
                  slimeDam.checkDamTurbidityNtu > 25
                    ? 'text-[#B45309]'
                    : 'text-[#1E6B52]'
                }`}
              >
                {slimeDam.checkDamTurbidityNtu > 25
                  ? 'Exceeds Limit'
                  : 'Within IBM Limit'}
              </span>
            </div>
          </div>

          <div className="bg-[#F6F1E7] border border-[#E5DEC9] rounded-[12px] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#5C5446]">
                Garland Drain Silt Load
              </span>
              <Filter className="w-4 h-4 text-[#B84A27]" aria-hidden="true" />
            </div>
            <p className="font-serif text-2xl font-bold tabular-nums text-[#14233C] mt-1.5">
              {slimeDam.garlandSiltPct}%
            </p>
            <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-[#E5DEC9] text-xs">
              <span className="text-[#6E6556]">Desilt trigger: &gt;= 65%</span>
              <span
                className={`font-semibold whitespace-nowrap ${
                  slimeDam.garlandSiltPct >= 65
                    ? 'text-[#B45309]'
                    : 'text-[#1E6B52]'
                }`}
              >
                {slimeDam.siltTrapFlushed
                  ? 'Trap Clear'
                  : slimeDam.garlandSiltPct >= 65
                    ? 'Desilt Now'
                    : 'Pre-Monsoon Silt'}
              </span>
            </div>
          </div>

          <div className="bg-[#F6F1E7] border border-[#E5DEC9] rounded-[12px] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#5C5446]">
                Recycled Process Water
              </span>
              <Droplets className="w-4 h-4 text-[#1E6B52]" aria-hidden="true" />
            </div>
            <p className="font-serif text-2xl font-bold tabular-nums text-[#1E6B52] mt-1.5">
              {slimeDam.processWaterRecycledPct}%
            </p>
            <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-[#E5DEC9] text-xs">
              <span className="text-[#6E6556]">Beneficiation loop</span>
              <span className="font-semibold text-[#1E6B52] whitespace-nowrap">
                {dewateringPumpActive ? 'Pump Boosted' : 'Closed-Loop'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Section: Interactive OB Dump Bio-Reclamation Planner */}
      <section
        aria-labelledby="reclamation-calc-heading"
        className="bg-[#FFFDF9] border border-[#E5DEC9] rounded-[16px] p-6 shadow-[0_2px_10px_rgba(20,35,60,0.04)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-[#EFE8D8]">
          <div>
            <h2
              id="reclamation-calc-heading"
              className="font-serif text-xl font-bold text-[#14233C]"
            >
              OB Dump Bio-Reclamation Planner
            </h2>
            <p className="text-xs text-[#6E6556] mt-0.5">
              Native Odisha &amp; West Singhbhum slope stabilization prescription · Infinite-Slope FoS &amp; IBM 5-Star Rating impact
            </p>
          </div>
          <span className="text-xs font-semibold text-[#9C4221] bg-[#F6EDE0] px-3 py-1 rounded-[7px] self-start sm:self-auto">
            Tier: {prescription.stabilizationTier}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6 items-start">
          {/* Sliders + Live-Tilting Slope Cross-Section */}
          <div className="lg:col-span-5 space-y-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="slope-angle-slider"
                  className="text-sm font-semibold text-[#14233C]"
                >
                  Dump Slope Angle
                </label>
                <span className="text-sm font-bold font-mono tabular-nums text-[#B84A27]">
                  {prescription.slopeAngleDeg}°
                </span>
              </div>
              <input
                id="slope-angle-slider"
                type="range"
                min={15}
                max={45}
                step={1}
                value={slopeAngleDeg}
                onChange={(e) => onSlopeChange(Number(e.target.value))}
                className="w-full h-2 bg-[#EFE8D8] rounded-lg accent-[#B84A27] cursor-pointer"
              />
              <div className="flex justify-between text-xs font-mono text-[#6E6556] mt-1.5">
                <span>15° (Terraced)</span>
                <span>30° (Moderate)</span>
                <span>45° (Steep Toe)</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="area-hectares-slider"
                  className="text-sm font-semibold text-[#14233C]"
                >
                  Reclamation Area
                </label>
                <span className="text-sm font-bold font-mono tabular-nums text-[#B84A27]">
                  {prescription.areaHectares} ha
                </span>
              </div>
              <input
                id="area-hectares-slider"
                type="range"
                min={1}
                max={20}
                step={0.5}
                value={areaHectares}
                onChange={(e) => onAreaChange(Number(e.target.value))}
                className="w-full h-2 bg-[#EFE8D8] rounded-lg accent-[#B84A27] cursor-pointer"
              />
              <div className="flex justify-between text-xs font-mono text-[#6E6556] mt-1.5">
                <span>1 ha</span>
                <span>10 ha</span>
                <span>20 ha</span>
              </div>
            </div>

            {/* Live-Tilting SVG Slope Cross-Section (15°–45°) */}
            <div className="bg-[#FAF7F0] border border-[#E5DEC9] rounded-[12px] p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs mb-2">
                <span className="font-semibold text-[#14233C]">
                  OB Slope Cross-Section ({slopeStability.slopeAngleDeg}°)
                </span>
                <span className="font-mono tabular-nums text-[#5C5446]">
                  Face: {slopeStability.slopeSurfaceAreaM2.toLocaleString()} m²
                </span>
              </div>

              <svg
                viewBox="0 0 460 220"
                role="img"
                aria-label={`Overburden dump slope tilted at ${slopeStability.slopeAngleDeg} degrees with golden coir-matting blanket and vetiver contour tufts`}
                className="w-full h-auto"
              >
                <rect x="0" y="0" width="460" height="220" rx="6" fill="#FAF7F0" />

                {/* Hematite Overburden Polygon */}
                <polygon
                  points={`${plateauStartX},${slopeCrestY} ${crestX},${slopeCrestY} ${toeX},${toeY} ${plateauStartX},${toeY}`}
                  fill="#9A462B"
                  stroke="#6E301B"
                  strokeWidth="1.5"
                />

                {/* Subtle geological strata lines inside overburden */}
                <line
                  x1={plateauStartX + 12}
                  y1={(slopeCrestY + toeY) / 2}
                  x2={crestX + (toeX - crestX) * 0.45}
                  y2={(slopeCrestY + toeY) / 2}
                  stroke="#7D341D"
                  strokeWidth="1"
                  strokeDasharray="6 5"
                  opacity="0.6"
                />
                <line
                  x1={plateauStartX + 12}
                  y1={toeY - 22}
                  x2={toeX - 28}
                  y2={toeY - 22}
                  stroke="#7D341D"
                  strokeWidth="1"
                  strokeDasharray="8 6"
                  opacity="0.55"
                />
                <text
                  x={plateauStartX + 16}
                  y={toeY - 8}
                  fontSize="9.5"
                  fontWeight="600"
                  fill="#FAF7F0"
                  opacity="0.9"
                >
                  Hematite Overburden
                </text>

                {/* Golden Coir-Matting Blanket along tilted slope face */}
                <polygon
                  points={`${crestX},${slopeCrestY} ${toeX},${toeY} ${coirOuterToeX},${coirOuterToeY} ${coirOuterCrestX},${coirOuterCrestY}`}
                  fill="#DDA13B"
                  stroke="#9C6A14"
                  strokeWidth="0.9"
                />
                <line
                  x1={crestX}
                  y1={slopeCrestY}
                  x2={toeX}
                  y2={toeY}
                  stroke="#F7DF9C"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />

                {/* Vetiver Contour Tufts + Deep Root Systems */}
                {vetiverPositions.map((pt) => (
                  <g key={pt.t}>
                    {/* Vetiver fibrous roots anchoring into overburden */}
                    <path
                      d={`M ${pt.x} ${pt.y} L ${pt.x - 5} ${pt.y + 18} M ${pt.x} ${pt.y} L ${pt.x + 1} ${pt.y + 22} M ${pt.x} ${pt.y} L ${pt.x + 6} ${pt.y + 16}`}
                      stroke="#D7E6D8"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                      opacity="0.85"
                    />
                    {/* Upright vetiver grass blades */}
                    <path
                      d={`M ${pt.x} ${pt.y - 2} L ${pt.x - 7} ${pt.y - 17} M ${pt.x} ${pt.y - 2} L ${pt.x - 2} ${pt.y - 21} M ${pt.x} ${pt.y - 2} L ${pt.x + 4} ${pt.y - 19} M ${pt.x} ${pt.y - 2} L ${pt.x + 8} ${pt.y - 14}`}
                      stroke="#1E6B52"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                    />
                  </g>
                ))}

                {/* Base datum line & Toe Angle Arc */}
                <line
                  x1="16"
                  y1={toeY}
                  x2="442"
                  y2={toeY}
                  stroke="#5C5446"
                  strokeWidth="1.5"
                />
                <path
                  d={`M ${arcStartX} ${arcStartY} A ${arcRadius} ${arcRadius} 0 0 1 ${arcEndX} ${arcEndY}`}
                  fill="none"
                  stroke="#FAF7F0"
                  strokeWidth="1.5"
                />
                <text
                  x={toeX - 66}
                  y={toeY - 10}
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="IBM Plex Mono, monospace"
                  fill="#FAF7F0"
                >
                  {slopeStability.slopeAngleDeg}°
                </text>

                {/* Toe Drain Marker */}
                <rect
                  x={toeX + 6}
                  y={toeY - 8}
                  width="24"
                  height="8"
                  rx="2"
                  fill="#2E7D6B"
                  opacity="0.75"
                />
                <text
                  x={toeX + 18}
                  y={toeY + 14}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#5C5446"
                >
                  Garland Toe
                </text>
              </svg>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#5C5446] mt-2 pt-2 border-t border-[#E5DEC9]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#9A462B] inline-block" />
                  <span>Hematite OB</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#DDA13B] inline-block" />
                  <span>Golden Coir-Matting</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#1E6B52] inline-block" />
                  <span>Vetiver Contour Tufts (+14.5 kPa)</span>
                </span>
              </div>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => onApplyBioPlan(prescription)}
                className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-[10px] text-sm font-semibold transition-colors cursor-pointer ${
                  isCurrentApplied
                    ? 'bg-[#ECFDF5] text-[#1E6B52] border border-[#A7F3D0]'
                    : 'bg-[#B84A27] hover:bg-[#9C3D1E] text-white shadow-xs'
                }`}
              >
                <Sprout className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isCurrentApplied
                    ? 'Prescription Locked into Shift Summary'
                    : 'Lock Prescription to Shift Plan'}
                </span>
              </button>
            </div>
          </div>

          {/* Right Column: 3-Card FoS Comparison Strip + Calculated Prescription Output */}
          <div className="lg:col-span-7 space-y-4">
            {/* 3-Card Infinite-Slope FoS Comparison Strip */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-[#14233C]">
                  Infinite-Slope Factor of Safety (FoS) · Minimum Safe Floor 1.30
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#6E6556]">
                  Slope Area: {slopeStability.slopeSurfaceAreaM2.toLocaleString()} m²
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9]">
                  <p className="text-xs font-medium text-[#5C5446]">Dry FoS</p>
                  <p className="font-serif text-2xl font-bold tabular-nums text-[#14233C] mt-1">
                    {slopeStability.dryFos.toFixed(2)}
                  </p>
                  <p className="text-[11px] text-[#6E6556] mt-1">
                    Pre-monsoon dry shear (rᵤ = 0)
                  </p>
                </div>

                <div
                  className={`p-3.5 rounded-[12px] border ${
                    slopeStability.monsoonBareCritical
                      ? 'bg-[#FEF2F2] border-[#FECACA]'
                      : 'bg-[#F6F1E7] border-[#E5DEC9]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <p
                      className={`text-xs font-semibold ${
                        slopeStability.monsoonBareCritical
                          ? 'text-[#B91C1C]'
                          : 'text-[#5C5446]'
                      }`}
                    >
                      Monsoon Bare FoS
                    </p>
                    {slopeStability.monsoonBareCritical ? (
                      <ShieldAlert
                        className="w-4 h-4 text-[#B91C1C] shrink-0"
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>
                  <p
                    className={`font-serif text-2xl font-bold tabular-nums mt-1 ${
                      slopeStability.monsoonBareCritical
                        ? 'text-[#B91C1C]'
                        : 'text-[#14233C]'
                    }`}
                  >
                    {slopeStability.monsoonUnreinforcedFos.toFixed(2)}
                  </p>
                  <p
                    className={`text-[11px] font-medium mt-1 ${
                      slopeStability.monsoonBareCritical
                        ? 'text-[#991B1B]'
                        : 'text-[#6E6556]'
                    }`}
                  >
                    {slopeStability.monsoonBareCritical
                      ? 'Warning: < 1.30 (rᵤ = 0.35)'
                      : 'Safe bare (rᵤ = 0.35)'}
                  </p>
                </div>

                <div
                  className={`p-3.5 rounded-[12px] border ${
                    slopeStability.bioReinforcedSafe
                      ? 'bg-[#ECFDF5] border-[#A7F3D0]'
                      : 'bg-[#FFFBEB] border-[#FDE68A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <p
                      className={`text-xs font-semibold ${
                        slopeStability.bioReinforcedSafe
                          ? 'text-[#1E6B52]'
                          : 'text-[#B45309]'
                      }`}
                    >
                      Coir + Vetiver Reinforced FoS
                    </p>
                    <ShieldCheck
                      className={`w-4 h-4 shrink-0 ${
                        slopeStability.bioReinforcedSafe
                          ? 'text-[#1E6B52]'
                          : 'text-[#B45309]'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  <p
                    className={`font-serif text-2xl font-bold tabular-nums mt-1 ${
                      slopeStability.bioReinforcedSafe
                        ? 'text-[#1E6B52]'
                        : 'text-[#B45309]'
                    }`}
                  >
                    {slopeStability.bioReinforcedFos.toFixed(2)}
                  </p>
                  <p
                    className={`text-[11px] font-medium mt-1 ${
                      slopeStability.bioReinforcedSafe
                        ? 'text-[#1E6B52]'
                        : 'text-[#92400E]'
                    }`}
                  >
                    {slopeStability.bioReinforcedSafe
                      ? 'Monsoon Safe (+14.5 kPa roots)'
                      : 'Terracing Needed (< 1.30)'}
                  </p>
                </div>
              </div>
            </div>

            {/* Existing Prescription Output Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9]">
                <p className="text-xs font-medium text-[#5C5446]">
                  Biodegradable Coir-Matting Rolls
                </p>
                <p className="font-serif text-2xl font-bold tabular-nums text-[#14233C] mt-1">
                  {prescription.coirMattingRolls.toLocaleString()} rolls
                </p>
                <p className="text-xs text-[#6E6556] mt-1">
                  100 m²/roll geo-grid erosion blanket
                </p>
              </div>

              <div className="p-4 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9]">
                <p className="text-xs font-medium text-[#5C5446]">
                  Vetiver Grass Slips (Slope Binding)
                </p>
                <p className="font-serif text-2xl font-bold tabular-nums text-[#14233C] mt-1">
                  {prescription.vetiverSlips.toLocaleString()} slips
                </p>
                <p className="text-xs text-[#6E6556] mt-1">
                  Dense contour hedgerows against monsoon gullying
                </p>
              </div>

              <div className="p-4 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9] sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#5C5446]">
                    Native Jharkhand / Odisha Sapling Mix
                  </p>
                  <span className="text-sm font-bold font-mono tabular-nums text-[#14233C]">
                    {prescription.totalNativeSaplings.toLocaleString()} total saplings
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3 mt-3 pt-3 border-t border-[#DFD6C2] text-xs">
                  <div>
                    <span className="text-[#6E6556] block">Karanj (40%)</span>
                    <span className="font-mono font-semibold tabular-nums text-[#14233C]">
                      {prescription.saplingBreakdown.karanj.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6E6556] block">Sal (35%)</span>
                    <span className="font-mono font-semibold tabular-nums text-[#14233C]">
                      {prescription.saplingBreakdown.sal.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6E6556] block">Bamboo (25%)</span>
                    <span className="font-mono font-semibold tabular-nums text-[#14233C]">
                      {prescription.saplingBreakdown.bamboo.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9]">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#5C5446]">
                  <Leaf className="w-3.5 h-3.5 text-[#1E6B52]" aria-hidden="true" />
                  <span>Est. 5-Year CO₂ Sequestration</span>
                </div>
                <p className="font-serif text-2xl font-bold tabular-nums text-[#1E6B52] mt-1">
                  {prescription.fiveYearCo2Tonnes.toLocaleString()} tCO₂e
                </p>
              </div>

              <div className="p-4 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9]">
                <p className="text-xs font-medium text-[#5C5446]">
                  Projected IBM 5-Star Rating Boost
                </p>
                <p className="font-serif text-2xl font-bold tabular-nums text-[#B84A27] mt-1">
                  +{prescription.ibmRatingBoostPoints} pts
                </p>
                <p className="text-xs text-[#6E6556] mt-1">
                  Module 3: Progressive Mine Closure &amp; Greening
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
