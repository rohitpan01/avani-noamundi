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
import {
  HAZARD_SCENARIOS,
  NOAMUNDI_MAP_PINS,
  type HazardScenario,
} from './data/noamundiData';
import type {
  BioReclamationPrescription,
  DispatchedTicket,
} from './utils/complianceMath';

interface OperationalToast {
  message: string;
  actionLabel?: string;
  targetPinId?: string;
}

const SCENARIO_TO_PIN_ID: Record<string, string> = {
  'sector-b-dust': 'pin-sector-b-dust',
  'bench-4-bund': 'pin-hill2-bench4',
  'crusher-ppe': 'pin-crusher-station',
  'garland-drain-silt': 'pin-check-dam-3',
};

function findMatchingPinIdForScenario(scenario: HazardScenario): string {
  const direct = SCENARIO_TO_PIN_ID[scenario.id];
  if (direct) return direct;

  let closestId = NOAMUNDI_MAP_PINS[0].id;
  let closestDistSq = Infinity;
  for (const pin of NOAMUNDI_MAP_PINS) {
    const dLat = pin.position.lat - scenario.coordinates.lat;
    const dLng = pin.position.lng - scenario.coordinates.lng;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < closestDistSq) {
      closestDistSq = distSq;
      closestId = pin.id;
    }
  }
  return closestId;
}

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

  const [rainfallMmHr, setRainfallMmHr] = useState<number>(24);
  const [dewateringPumpActive, setDewateringPumpActive] = useState<boolean>(false);
  const [siltTrapFlushed, setSiltTrapFlushed] = useState<boolean>(false);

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

  const [toast, setToast] = useState<OperationalToast | null>(null);
  const [mapTargetPinId, setMapTargetPinId] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const delay = toast.actionLabel ? 7000 : 4500;
    const timer = window.setTimeout(() => setToast(null), delay);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function handleApproveDispatch(scenario: HazardScenario) {
    const matchedPinId = findMatchingPinIdForScenario(scenario);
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
      setToast({
        message: `Ticket ${ticketNumber} approved & dispatched: ${scenario.ticketLabel}`,
        actionLabel: 'Route Tanker on Map →',
        targetPinId: matchedPinId,
      });
      return [newTicket, ...prev];
    });
  }

  function handleApplyBioPlan(plan: BioReclamationPrescription) {
    setAppliedBioPlan(plan);
    setToast({
      message: `Locked ${plan.areaHectares} ha bio-reclamation plan (+${plan.ibmRatingBoostPoints} IBM pts) into Shift Summary.`,
    });
  }

  function handleToggleDewateringPump() {
    setDewateringPumpActive((prev) => {
      const next = !prev;
      setToast({
        message: next
          ? 'Auxiliary pontoon dewatering pump activated (+5,200 m³/hr return to beneficiation).'
          : 'Auxiliary dewatering pump placed on standby.',
      });
      return next;
    });
  }

  function handleFlushSiltTrap() {
    setSiltTrapFlushed((prev) => {
      const next = !prev;
      setToast({
        message: next
          ? 'Silt Trap #2 flushed — garland drain obstruction cleared & turbidity reduced.'
          : 'Silt Trap #2 returned to pre-monsoon silt accumulation simulation.',
      });
      return next;
    });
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
              setToast({
                message: `Site photo audit complete: ${scenario.severity} — ${scenario.title}`,
              });
            }}
            dispatchedTickets={dispatchedTickets}
            onApproveDispatch={handleApproveDispatch}
          />
        ) : null}

        {activeTab === 'map' ? (
          <NoamundiMapTab
            mode={mode}
            targetPinId={mapTargetPinId}
            onRouteDispatched={(log) => {
              setRouteDispatchLogs((prev) => [log, ...prev]);
              setToast({
                message: `Dispatched ${log.vehicleRole}: ${log.fromName} → ${log.toName} (${log.distanceText})`,
              });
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
            rainfallMmHr={rainfallMmHr}
            dewateringPumpActive={dewateringPumpActive}
            siltTrapFlushed={siltTrapFlushed}
            onRainfallChange={setRainfallMmHr}
            onToggleDewateringPump={handleToggleDewateringPump}
            onFlushSiltTrap={handleFlushSiltTrap}
          />
        ) : null}

        {activeTab === 'summary' ? (
          <ShiftSummaryTab
            dispatchedTickets={dispatchedTickets}
            appliedBioPlan={appliedBioPlan}
            routeDispatchLogs={routeDispatchLogs}
            rainfallMmHr={rainfallMmHr}
            dewateringPumpActive={dewateringPumpActive}
            siltTrapFlushed={siltTrapFlushed}
            onReportDownloaded={() =>
              setToast({
                message:
                  'Avani Shift Compliance Report (PDF) downloaded for MEMC handover.',
              })
            }
          />
        ) : null}
      </main>

      {/* Non-intrusive Operational Confirmation Toast */}
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-lg bg-[#14233C] text-[#FAF7F0] px-4 py-3 rounded-[12px] shadow-xl border border-[#2A3F5F] flex flex-wrap sm:flex-nowrap items-center gap-3 no-print"
        >
          <CheckCircle2
            className="w-4 h-4 text-emerald-400 shrink-0"
            aria-hidden="true"
          />
          <p className="text-xs font-medium leading-snug flex-1 min-w-[180px]">
            {toast.message}
          </p>
          {toast.actionLabel && toast.targetPinId ? (
            <button
              type="button"
              onClick={() => {
                setMapTargetPinId(toast.targetPinId ?? null);
                setActiveTab('map');
                setToast(null);
              }}
              className="px-3 py-1.5 min-h-[34px] rounded-[8px] bg-[#E8C58E] hover:bg-[#DFB675] text-[#14233C] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {toast.actionLabel}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setToast(null)}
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
