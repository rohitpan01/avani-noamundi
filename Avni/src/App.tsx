import { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { BioReclamationTab } from './components/BioReclamationTab';
import { HazardAuditTab } from './components/HazardAuditTab';
import { NoamundiMapTab } from './components/NoamundiMapTab';
import { ShiftSummaryTab } from './components/ShiftSummaryTab';
import {
  TopHeader,
  type DashboardTab,
  type WorkspaceMode,
} from './components/TopHeader';
import { HAZARD_SCENARIOS, type HazardScenario } from './data/noamundiData';
import type {
  BioReclamationPrescription,
  DispatchedTicket,
} from './utils/complianceMath';

export default function App() {
  const [mode, setMode] = useState<WorkspaceMode>('offline');
  const [activeTab, setActiveTab] = useState<DashboardTab>('audit');
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    HAZARD_SCENARIOS[0].id
  );
  const [customScenario, setCustomScenario] = useState<HazardScenario | null>(null);
  const [dispatchedTickets, setDispatchedTickets] = useState<DispatchedTicket[]>([]);

  const [slopeAngleDeg, setSlopeAngleDeg] = useState<number>(28);
  const [areaHectares, setAreaHectares] = useState<number>(6.5);
  const [appliedBioPlan, setAppliedBioPlan] =
    useState<BioReclamationPrescription | null>(null);

  const [routeDispatchLogs, setRouteDispatchLogs] = useState<
    Array<{
      id: string;
      vehicleRole: string;
      fromName: string;
      toName: string;
      distanceText: string;
      dispatchedAt: string;
    }>
  >([]);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  function handleApproveDispatch(scenario: HazardScenario) {
    setDispatchedTickets((prev) => {
      if (prev.some((t) => t.scenarioId === scenario.id)) return prev;
      const ticketNumber = `NG-${104 + prev.length}`;
      const timeStr = `${new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })} IST`;
      const newTicket: DispatchedTicket = {
        id: ticketNumber,
        scenarioId: scenario.id,
        title: scenario.title,
        sector: scenario.sector,
        severity: scenario.severity,
        actionSummary: scenario.recommendedAction,
        waterSavedLiters: scenario.waterSavedLiters,
        finesRecoveredTonnes: scenario.finesRecoveredTonnes,
        dispatchedAt: timeStr,
      };
      setToastMessage(
        `Ticket ${ticketNumber} approved & dispatched: ${scenario.ticketLabel}`
      );
      return [newTicket, ...prev];
    });
  }

  function handleApplyBioPlan(plan: BioReclamationPrescription) {
    setAppliedBioPlan(plan);
    setToastMessage(
      `Locked ${plan.areaHectares} ha bio-reclamation plan (+${plan.ibmRatingBoostPoints} IBM pts) into Shift Summary.`
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F0] text-[#14233C] flex flex-col">
      {/* Tier 1/2 Demo Key Quota Defense Banner */}
      {mapsQuotaExceeded ? (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm no-print"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      ) : null}

      <TopHeader
        mode={mode}
        onModeChange={setMode}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        dispatchedCount={dispatchedTickets.length}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5">
        {activeTab === 'audit' ? (
          <HazardAuditTab
            mode={mode}
            onModeChange={setMode}
            scenarios={HAZARD_SCENARIOS}
            selectedScenarioId={selectedScenarioId}
            onSelectScenario={setSelectedScenarioId}
            customScenario={customScenario}
            onCustomScenarioAnalyzed={(scenario) => {
              setCustomScenario(scenario);
              setSelectedScenarioId(scenario.id);
              setToastMessage(
                `Gemini Vision audit complete: ${scenario.severity} — ${scenario.title}`
              );
            }}
            dispatchedTickets={dispatchedTickets}
            onApproveDispatch={handleApproveDispatch}
          />
        ) : null}

        {activeTab === 'map' ? (
          <NoamundiMapTab
            onRouteDispatched={(log) => {
              setRouteDispatchLogs((prev) => [log, ...prev]);
              setToastMessage(
                `Dispatched ${log.vehicleRole}: ${log.fromName} → ${log.toName} (${log.distanceText})`
              );
            }}
          />
        ) : null}

        {activeTab === 'reclamation' ? (
          <BioReclamationTab
            slopeAngleDeg={slopeAngleDeg}
            areaHectares={areaHectares}
            onSlopeChange={setSlopeAngleDeg}
            onAreaChange={setAreaHectares}
            appliedBioPlan={appliedBioPlan}
            onApplyBioPlan={handleApplyBioPlan}
          />
        ) : null}

        {activeTab === 'summary' ? (
          <ShiftSummaryTab
            dispatchedTickets={dispatchedTickets}
            appliedBioPlan={appliedBioPlan}
            routeDispatchLogs={routeDispatchLogs}
            onReportDownloaded={() =>
              setToastMessage('Avani Shift Compliance Report (PDF) downloaded for MEMC handover.')
            }
          />
        ) : null}
      </main>

      {/* Non-intrusive Operational Confirmation Toast */}
      {toastMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-md bg-[#14233C] text-[#FAF7F0] px-4 py-3 rounded-[12px] shadow-xl border border-[#2A3F5F] flex items-center gap-3 no-print"
        >
          <CheckCircle2
            className="w-4 h-4 text-emerald-400 shrink-0"
            aria-hidden="true"
          />
          <p className="text-xs font-medium leading-snug">{toastMessage}</p>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss notification"
            className="text-slate-300 hover:text-white p-1 rounded cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
