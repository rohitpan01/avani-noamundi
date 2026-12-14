import { CheckCircle2, Droplets, Leaf, Sprout } from 'lucide-react';
import { ZERO_EFFLUENT_METRICS } from '../data/noamundiData';
import {
  calculateBioReclamation,
  type BioReclamationPrescription,
} from '../utils/complianceMath';

interface BioReclamationTabProps {
  slopeAngleDeg: number;
  areaHectares: number;
  onSlopeChange: (val: number) => void;
  onAreaChange: (val: number) => void;
  appliedBioPlan: BioReclamationPrescription | null;
  onApplyBioPlan: (plan: BioReclamationPrescription) => void;
}

export function BioReclamationTab({
  slopeAngleDeg,
  areaHectares,
  onSlopeChange,
  onAreaChange,
  appliedBioPlan,
  onApplyBioPlan,
}: BioReclamationTabProps) {
  const prescription = calculateBioReclamation(slopeAngleDeg, areaHectares);

  const isCurrentApplied =
    appliedBioPlan !== null &&
    appliedBioPlan.slopeAngleDeg === prescription.slopeAngleDeg &&
    appliedBioPlan.areaHectares === prescription.areaHectares;

  return (
    <div className="space-y-6">
      {/* Top Section: Zero-Effluent Discharge Monitor */}
      <section aria-labelledby="zero-effluent-heading">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2
              id="zero-effluent-heading"
              className="font-serif text-xl font-bold text-[#14233C]"
            >
              Zero-Effluent Discharge Monitor
            </h2>
            <p className="text-xs text-[#6E6556] mt-0.5">
              Noamundi Slime Pond #1 &amp; Garland Check-Dam Network · Statutory environmental baselines
            </p>
          </div>
          <span className="text-xs font-semibold text-[#1E6B52] inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>Zero-Liquid-Discharge Compliant</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {ZERO_EFFLUENT_METRICS.map((metric) => (
            <div
              key={metric.id}
              className="bg-[#FFFDF9] border border-[#E5DEC9] rounded-[16px] p-5 shadow-[0_2px_10px_rgba(20,35,60,0.04)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#5C5446]">
                  {metric.label}
                </span>
                <Droplets className="w-4 h-4 text-[#1E6B52]" aria-hidden="true" />
              </div>
              <p className="font-serif text-3xl font-bold tabular-nums text-[#14233C] mt-2">
                {metric.value}
              </p>
              <div className="flex items-center justify-between gap-2 mt-3.5 pt-3 border-t border-[#EFE8D8] text-xs">
                <span className="text-[#6E6556]">{metric.benchmark}</span>
                <span className="font-semibold text-[#1E6B52] whitespace-nowrap">
                  {metric.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Section: Interactive OB Dump Bio-Reclamation Calculator */}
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
              Native Odisha &amp; West Singhbhum slope stabilization prescription · IBM 5-Star Rating impact
            </p>
          </div>
          <span className="text-xs font-semibold text-[#9C4221] bg-[#F6EDE0] px-3 py-1 rounded-[7px] self-start sm:self-auto">
            Tier: {prescription.stabilizationTier}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6 items-start">
          {/* Sliders */}
          <div className="lg:col-span-5 space-y-6">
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

            <div className="pt-2">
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

          {/* Calculated Prescription Output */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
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
      </section>
    </div>
  );
}
