import { useState } from 'react';
import { Download, Loader2, Printer, ShieldCheck } from 'lucide-react';
import {
  calculateSlimeDamHydrology,
  computeShiftSummaryMetrics,
  formatShiftReportText,
  type BioReclamationPrescription,
  type DispatchedTicket,
} from '../utils/complianceMath';
import {
  generateShiftCompliancePdf,
  type RouteDispatchEntry,
} from '../utils/pdfReport';

interface ShiftSummaryTabProps {
  dispatchedTickets: DispatchedTicket[];
  appliedBioPlan: BioReclamationPrescription | null;
  routeDispatchLogs: RouteDispatchEntry[];
  rainfallMmHr: number;
  dewateringPumpActive: boolean;
  siltTrapFlushed: boolean;
  onReportDownloaded: () => void;
}

export function ShiftSummaryTab({
  dispatchedTickets,
  appliedBioPlan,
  routeDispatchLogs,
  rainfallMmHr,
  dewateringPumpActive,
  siltTrapFlushed,
  onReportDownloaded,
}: ShiftSummaryTabProps) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const metrics = computeShiftSummaryMetrics(dispatchedTickets, appliedBioPlan);
  const slimeDam = calculateSlimeDamHydrology(
    rainfallMmHr,
    dewateringPumpActive,
    siltTrapFlushed
  );
  const shiftTimestamp = '2026-12-10 · Shift A (06:00–14:00 IST)';
  const auditPlainText = formatShiftReportText(
    metrics,
    dispatchedTickets,
    appliedBioPlan,
    shiftTimestamp,
    slimeDam
  );

  async function handleDownloadPdf() {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await generateShiftCompliancePdf({
        metrics,
        dispatchedTickets,
        appliedBioPlan,
        routeDispatchLogs,
        shiftTimestamp,
        slimeDam,
      });
      onReportDownloaded();
    } finally {
      setDownloadingPdf(false);
    }
  }

  return (
    <section
      aria-labelledby="shift-summary-heading"
      className="print-card bg-[#FFFDF9] border border-[#E5DEC9] rounded-[16px] p-6 sm:p-8 max-w-5xl mx-auto shadow-[0_2px_12px_rgba(20,35,60,0.05)]"
    >
      {/* Print-Only Brand Header */}
      <div className="hidden print-only items-center gap-3 pb-4 mb-4 border-b border-[#14233C]">
        <div className="w-10 h-10 rounded-full overflow-hidden p-0 shrink-0">
          <img
            src="/assets/aistudio/image_4b525832.png"
            alt="Avani emblem"
            className="w-full h-full rounded-full object-cover object-center"
          />
        </div>
        <div>
          <p className="font-serif text-lg font-bold text-[#14233C] leading-none">
            Avani
          </p>
          <p className="text-[11px] text-[#9C4221] mt-0.5">
            MEMC Operational &amp; Environmental Compliance Report
          </p>
        </div>
      </div>

      {/* Executive Dossier Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-6 border-b border-[#EFE8D8]">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#9C4221]">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Avani · Tata Steel · IBM Bhubaneswar Region · DGMS Chaibasa Zone</span>
          </div>
          <h2
            id="shift-summary-heading"
            className="font-serif text-2xl sm:text-[26px] font-bold text-[#14233C] mt-1"
          >
            Executive Shift Compliance &amp; IBM 5-Star Summary
          </h2>
          <p className="text-xs text-[#6E6556] mt-1">
            Noamundi Iron Ore Mine (West Singhbhum, Jharkhand) · {shiftTimestamp}
          </p>
        </div>

        <div className="flex items-center gap-2.5 no-print shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-[#14233C] bg-[#FAF7F0] hover:bg-[#EFE8D8] border border-[#E5DEC9] rounded-[10px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadPdf()}
            disabled={downloadingPdf}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-white bg-[#B84A27] hover:bg-[#9C3D1E] rounded-[10px] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs disabled:opacity-60"
          >
            {downloadingPdf ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {downloadingPdf ? 'Generating PDF...' : 'Download Shift Report (PDF)'}
            </span>
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 py-6 border-b border-[#EFE8D8]">
        <div className="p-4 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9]">
          <p className="text-xs font-medium text-[#5C5446]">Today&apos;s Zero-Harm Score</p>
          <p className="font-serif text-2xl font-bold tabular-nums text-[#1E6B52] mt-1">
            {metrics.zeroHarmScore} / 100
          </p>
          <p className="text-xs text-[#6E6556] mt-1">
            {metrics.criticalResolved} critical hazards actioned
          </p>
        </div>

        <div className="p-4 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9]">
          <p className="text-xs font-medium text-[#5C5446]">Water Saved (Targeted Misting)</p>
          <p className="font-serif text-2xl font-bold tabular-nums text-[#B84A27] mt-1">
            {metrics.waterSavedKl} kL
          </p>
          <p className="text-xs text-[#6E6556] mt-1">
            Vs scheduled blind haul-road spraying
          </p>
        </div>

        <div className="p-4 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9]">
          <p className="text-xs font-medium text-[#5C5446]">Sub-Grade Fines Recovered</p>
          <p className="font-serif text-2xl font-bold tabular-nums text-[#14233C] mt-1">
            {metrics.finesRecoveredTonnes} t
          </p>
          <p className="text-xs text-[#6E6556] mt-1">
            Garland drain &amp; slime pond recovery
          </p>
        </div>

        <div className="p-4 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9]">
          <p className="text-xs font-medium text-[#5C5446]">IBM 5-Star Rating Readiness</p>
          <p className="font-serif text-2xl font-bold tabular-nums text-[#14233C] mt-1">
            {metrics.ibmStarReadiness}%
          </p>
          <p className="text-xs text-[#6E6556] mt-1">
            MEMC Sustainable Mining Index
          </p>
        </div>
      </div>

      {/* Live Zero-Effluent & Slime Dam Telemetry Strip */}
      <div
        className="py-5 border-b border-[#EFE8D8]"
        data-report-checksum={auditPlainText.length}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="font-serif text-base font-bold text-[#14233C]">
            Zero-Effluent &amp; Slime Pond #1 Hydrology
          </h3>
          <span
            className={`text-xs font-semibold ${
              slimeDam.status === 'Overflow Risk'
                ? 'text-[#B91C1C]'
                : slimeDam.status === 'Watch'
                  ? 'text-[#B45309]'
                  : 'text-[#1E6B52]'
            }`}
          >
            {slimeDam.status} · {slimeDam.rainfallMmHr} mm/hr rainfall
          </span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9]">
            <span className="text-[#5C5446] block">Slime Dam Freeboard</span>
            <span className="font-mono text-base font-bold tabular-nums text-[#14233C] mt-0.5 block">
              {slimeDam.freeboardMeters.toFixed(2)} m
            </span>
            <span className="text-[#6E6556]">Margin &gt;= 1.50 m</span>
          </div>
          <div className="p-3.5 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9]">
            <span className="text-[#5C5446] block">Check-Dam Turbidity</span>
            <span className="font-mono text-base font-bold tabular-nums text-[#14233C] mt-0.5 block">
              {slimeDam.checkDamTurbidityNtu} NTU
            </span>
            <span className="text-[#6E6556]">IBM Limit &lt;= 25 NTU</span>
          </div>
          <div className="p-3.5 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9]">
            <span className="text-[#5C5446] block">Garland Drain Silt</span>
            <span className="font-mono text-base font-bold tabular-nums text-[#14233C] mt-0.5 block">
              {slimeDam.garlandSiltPct}%
            </span>
            <span className="text-[#6E6556]">
              {slimeDam.siltTrapFlushed ? 'Trap #2 Flushed' : 'Pre-monsoon silt load'}
            </span>
          </div>
          <div className="p-3.5 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9]">
            <span className="text-[#5C5446] block">Process Water Recycled</span>
            <span className="font-mono text-base font-bold tabular-nums text-[#1E6B52] mt-0.5 block">
              {slimeDam.processWaterRecycledPct}%
            </span>
            <span className="text-[#6E6556]">
              {slimeDam.dewateringPumpActive ? 'Return pump active' : 'Base gravity return'}
            </span>
          </div>
        </div>
      </div>

      {/* Dispatched Corrective Tickets Table */}
      <div className="py-6 border-b border-[#EFE8D8]">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="font-serif text-base font-bold text-[#14233C]">
            Corrective Hazard &amp; Dust Tickets Dispatched ({dispatchedTickets.length})
          </h3>
          <span className="text-xs text-[#6E6556]">
            Audit-ready DGMS / IBM log
          </span>
        </div>

        {dispatchedTickets.length === 0 ? (
          <div className="p-6 text-center rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9] text-xs text-[#5C5446]">
            No corrective tickets dispatched yet in Shift A. Approve a diagnostic ticket in Field Hazard &amp; Dust Audit to populate this log.
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#E5DEC9] rounded-[12px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F6F1E7] border-b border-[#E5DEC9] text-[#5C5446]">
                  <th className="py-2.5 px-3 font-semibold">Ticket ID</th>
                  <th className="py-2.5 px-3 font-semibold">Location &amp; Issue</th>
                  <th className="py-2.5 px-3 font-semibold">Severity</th>
                  <th className="py-2.5 px-3 font-semibold">Action Directive</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Dispatched</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE8D8]">
                {dispatchedTickets.map((ticket) => (
                  <tr key={ticket.id} className="hover:bg-[#FAF7F0]">
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#14233C] whitespace-nowrap">
                      {ticket.id}
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-[#14233C]">{ticket.title}</p>
                      <p className="text-[#6E6556]">{ticket.sector}</p>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          ticket.severity === 'Critical'
                            ? 'text-[#B91C1C]'
                            : ticket.severity === 'Moderate'
                              ? 'text-[#B45309]'
                              : 'text-[#1E6B52]'
                        }`}
                      >
                        {ticket.severity}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[#353028]">
                      {ticket.actionSummary}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#5C5446] text-right whitespace-nowrap">
                      {ticket.dispatchedAt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Fleet Routing & Bio-Reclamation Sign-Off */}
      <div className="pt-6 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
        <div>
          <h3 className="font-serif text-base font-bold text-[#14233C] mb-2">
            Bio-Reclamation Commitment
          </h3>
          {appliedBioPlan ? (
            <div className="p-4 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9] space-y-1.5 text-[#353028]">
              <p className="font-semibold text-[#14233C]">
                {appliedBioPlan.areaHectares} ha @ {appliedBioPlan.slopeAngleDeg}° ({appliedBioPlan.stabilizationTier})
              </p>
              <p className="font-mono tabular-nums">
                {appliedBioPlan.coirMattingRolls.toLocaleString()} coir rolls ·{' '}
                {appliedBioPlan.vetiverSlips.toLocaleString()} vetiver slips
              </p>
              <p className="font-mono tabular-nums">
                {appliedBioPlan.totalNativeSaplings.toLocaleString()} native saplings ·{' '}
                {appliedBioPlan.fiveYearCo2Tonnes} tCO₂e (5-yr)
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9] text-[#5C5446]">
              Default slope prescription pending lock-in from Slime Pond &amp; Bio-Reclamation tab.
            </div>
          )}
        </div>

        <div>
          <h3 className="font-serif text-base font-bold text-[#14233C] mb-2">
            Fleet Dispatch Routes ({routeDispatchLogs.length})
          </h3>
          {routeDispatchLogs.length === 0 ? (
            <div className="p-4 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9] text-[#5C5446]">
              No tanker or supervisor dispatch routes calculated yet in Live Map &amp; Fleet Dispatch.
            </div>
          ) : (
            <ul className="space-y-2">
              {routeDispatchLogs.slice(0, 3).map((route) => (
                <li
                  key={route.id}
                  className="p-3.5 rounded-[12px] bg-[#F6F1E7] border border-[#E5DEC9] flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-semibold text-[#14233C]">
                      {route.vehicleRole}: {route.fromName} → {route.toName}
                    </p>
                    <p className="text-[#6E6556] mt-0.5">{route.dispatchedAt}</p>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-[#B84A27] whitespace-nowrap">
                    {route.distanceText}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
