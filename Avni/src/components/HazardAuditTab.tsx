import { useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Send,
  Upload,
} from 'lucide-react';
import type { HazardScenario } from '../data/noamundiData';
import type { DispatchedTicket, HazardSeverity } from '../utils/complianceMath';
import type { WorkspaceMode } from './TopHeader';

interface HazardAuditTabProps {
  mode: WorkspaceMode;
  onModeChange: (mode: WorkspaceMode) => void;
  scenarios: HazardScenario[];
  selectedScenarioId: string;
  onSelectScenario: (id: string) => void;
  customScenario: HazardScenario | null;
  onCustomScenarioAnalyzed: (scenario: HazardScenario) => void;
  dispatchedTickets: DispatchedTicket[];
  onApproveDispatch: (scenario: HazardScenario) => void;
}

function SeverityIndicator({ severity }: { severity: HazardSeverity }) {
  if (severity === 'Critical') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-xs font-semibold bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] whitespace-nowrap shrink-0">
        <AlertOctagon className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Critical</span>
      </span>
    );
  }
  if (severity === 'Moderate') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-xs font-semibold bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Moderate</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-xs font-semibold bg-[#ECFDF5] text-[#1E6B52] border border-[#A7F3D0] whitespace-nowrap shrink-0">
      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
      <span>Compliant</span>
    </span>
  );
}

export function HazardAuditTab({
  mode,
  onModeChange,
  scenarios,
  selectedScenarioId,
  onSelectScenario,
  customScenario,
  onCustomScenarioAnalyzed,
  dispatchedTickets,
  onApproveDispatch,
}: HazardAuditTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [analyzing, setAnalyzing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pendingOfflineFile, setPendingOfflineFile] = useState<{
    dataUrl: string;
    mimeType: string;
    fileName: string;
  } | null>(null);

  const allScenarios = customScenario ? [customScenario, ...scenarios] : scenarios;
  const activeIndex = Math.max(
    0,
    allScenarios.findIndex((s) => s.id === selectedScenarioId)
  );
  const activeScenario = allScenarios[activeIndex] ?? allScenarios[0];
  const progressPercent =
    allScenarios.length > 1
      ? Math.round((activeIndex / (allScenarios.length - 1)) * 100)
      : 0;

  const dispatchedTicket = dispatchedTickets.find(
    (t) => t.scenarioId === activeScenario.id
  );

  async function runLiveVisionInspection(
    dataUrl: string,
    mimeType: string,
    fileName: string
  ) {
    setAnalyzing(true);
    setUploadError(null);

    try {
      const response = await fetch('/api/analyze-hazard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType,
          sectorHint: `Uploaded Field Photo (${fileName})`,
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        title?: string;
        severity?: HazardSeverity;
        dgmsReference?: string;
        detectedIssues?: string[];
        recommendedAction?: string;
        ticketLabel?: string;
        waterSavedLiters?: number;
        finesRecoveredTonnes?: number;
      };

      if (!response.ok) {
        throw new Error(
          payload.error || `Inspection failed with status ${response.status}`
        );
      }

      const analyzed: HazardScenario = {
        id: `live-upload-${Date.now()}`,
        title: payload.title || `Uploaded Site Audit — ${fileName}`,
        shortLabel: fileName.slice(0, 22),
        sector: 'Live Field Capture · Noamundi',
        capturedAt: `${new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })} IST · Live Vision`,
        imageUrl: dataUrl,
        imageAlt: `Uploaded mine site inspection photo: ${fileName}`,
        severity: payload.severity ?? 'Moderate',
        dgmsReference: payload.dgmsReference ?? 'DGMS MMR 1961 & IBM MEMC Protocol',
        detectedIssues:
          payload.detectedIssues && payload.detectedIssues.length > 0
            ? payload.detectedIssues
            : ['Photo inspected. Verify local sector controls and PPE adherence.'],
        recommendedAction:
          payload.recommendedAction ??
          'Dispatch shift supervisor to verify sector conditions.',
        ticketLabel: payload.ticketLabel ?? 'Dispatch Shift Action',
        waterSavedLiters: payload.waterSavedLiters ?? 0,
        finesRecoveredTonnes: payload.finesRecoveredTonnes ?? 0,
        coordinates: { lat: 22.155, lng: 85.515 },
      };

      setPendingOfflineFile(null);
      onCustomScenarioAnalyzed(analyzed);
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Unable to complete Gemini Vision analysis.'
      );
    } finally {
      setAnalyzing(false);
    }
  }

  function handleFileSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      setUploadError('Please select a JPEG, PNG, or WebP site photograph.');
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setUploadError('Failed to read image file.');
        return;
      }

      if (mode === 'live') {
        void runLiveVisionInspection(dataUrl, file.type, file.name);
      } else {
        setPendingOfflineFile({
          dataUrl,
          mimeType: file.type,
          fileName: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  }

  return (
    <div className="space-y-4">
      {/* Atmospheric Cartographic Hero Strip */}
      <div className="relative rounded-[16px] overflow-hidden bg-[#14233C] border border-[#24385B] shadow-sm">
        {/* Subtle Topographic Contour Motif */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 180"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
        >
          <path
            d="M0,130 C240,70 420,170 680,95 C910,30 1050,125 1200,70"
            fill="none"
            stroke="#E6C79C"
            strokeWidth="1.5"
          />
          <path
            d="M0,155 C280,95 480,180 740,120 C960,65 1080,145 1200,100"
            fill="none"
            stroke="#E6C79C"
            strokeWidth="1"
          />
          <path
            d="M0,95 C210,40 400,140 650,65 C880,10 1020,90 1200,45"
            fill="none"
            stroke="#D98A5C"
            strokeWidth="1"
          />
          <circle cx="960" cy="70" r="46" fill="none" stroke="#E6C79C" strokeWidth="1" />
          <circle cx="960" cy="70" r="78" fill="none" stroke="#E6C79C" strokeWidth="0.75" />
          <circle cx="960" cy="70" r="112" fill="none" stroke="#D98A5C" strokeWidth="0.75" />
        </svg>

        <div className="relative px-5 py-4 sm:px-7 sm:py-4.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3.5 bg-gradient-to-r from-[#14233C] via-[#14233C]/95 to-[#1D3152]/90">
          <div className="max-w-2xl">
            <span className="inline-block px-2.5 py-0.5 rounded-[6px] bg-[#E8C58E] text-[#14233C] text-[10px] font-bold tracking-wider uppercase mb-1.5">
              West Singhbhum · IBM Bhubaneswar Region
            </span>
            <h2 className="font-serif text-xl sm:text-[24px] font-bold text-[#FFFDF9] leading-tight">
              The Field Hazard Ledger
            </h2>
            <p className="text-xs text-[#D6CFC2] mt-0.5">
              Inspect fugitive haul-road dust, bench safety berms, PPE compliance, and garland drain siltation across Noamundi.
            </p>
          </div>

          <div className="shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileSelected}
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={analyzing}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[42px] text-xs font-semibold text-[#14233C] bg-[#FAF7F0] hover:bg-[#EFE8D8] rounded-[10px] shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {analyzing ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#B84A27]" aria-hidden="true" />
              ) : (
                <Upload className="w-4 h-4 text-[#B84A27]" aria-hidden="true" />
              )}
              <span>{analyzing ? 'Inspecting Photo...' : 'Upload Site Photo'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Shift Inspection Chronometer Strip */}
      <div className="bg-[#FFFDF9] border border-[#E5DEC9] rounded-[16px] px-5 py-3.5 shadow-[0_2px_10px_rgba(20,35,60,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2.5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6E6556]">
              Shift Chronometer
            </span>
            <h3 className="font-serif text-base sm:text-lg font-bold text-[#14233C]">
              {activeScenario.title}
            </h3>
            <span className="text-xs italic text-[#9C4221]">
              {activeScenario.sector}
            </span>
          </div>
          <span className="text-xs font-mono font-semibold text-[#9C4221] bg-[#F6EDE0] px-2.5 py-0.5 rounded-[6px] self-start sm:self-auto whitespace-nowrap shrink-0">
            {activeScenario.capturedAt}
          </span>
        </div>

        {/* Chronometer Track */}
        <div className="relative h-1.5 bg-[#EFE8D8] rounded-full mb-3 overflow-hidden">
          <div
            className="h-full bg-[#B84A27] rounded-full transition-all duration-200"
            style={{ width: `${Math.max(12, progressPercent)}%` }}
          />
        </div>

        {/* Interactive Capture Chips */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {allScenarios.map((scenario) => {
            const isSelected = scenario.id === activeScenario.id;
            return (
              <button
                key={scenario.id}
                type="button"
                onClick={() => onSelectScenario(scenario.id)}
                aria-pressed={isSelected}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-semibold rounded-[999px] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-[#B84A27] text-white border-[#B84A27]'
                    : 'bg-[#FAF7F0] text-[#4E473B] border-[#E5DEC9] hover:border-[#C9BEA4] hover:text-[#14233C]'
                }`}
              >
                {scenario.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pending Offline Upload Notice / Error */}
      {pendingOfflineFile && mode === 'offline' ? (
        <div className="p-4 rounded-[14px] bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#78350F] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="font-bold">
              Site photograph staged: {pendingOfflineFile.fileName}
            </p>
            <p className="text-[#92400E] mt-0.5">
              Offline Field Simulation is currently active. Switch to Live Gemini Vision AI to inspect this capture.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onModeChange('live');
                void runLiveVisionInspection(
                  pendingOfflineFile.dataUrl,
                  pendingOfflineFile.mimeType,
                  pendingOfflineFile.fileName
                );
              }}
              className="px-3.5 py-2 min-h-[38px] bg-[#B84A27] text-white font-semibold rounded-[8px] hover:bg-[#9C3D1E] transition-colors whitespace-nowrap cursor-pointer"
            >
              Switch to Live AI &amp; Inspect
            </button>
            <button
              type="button"
              onClick={() => setPendingOfflineFile(null)}
              className="px-3 py-2 min-h-[38px] text-[#78350F] hover:bg-[#FEF3C7] rounded-[8px] font-medium whitespace-nowrap cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {uploadError ? (
        <div
          role="alert"
          className="p-3.5 rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]"
        >
          {uploadError}
        </div>
      ) : null}

      {/* Main 2-Column Editorial Inspection Split */}
      <section
        aria-labelledby="hazard-audit-heading"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Left Column: Select Field Capture */}
        <div className="lg:col-span-5 bg-[#FFFDF9] border border-[#E5DEC9] rounded-[16px] p-4 sm:p-5 shadow-[0_2px_10px_rgba(20,35,60,0.04)]">
          <div className="flex items-center justify-between gap-3 mb-3 pb-2.5 border-b border-[#EFE8D8]">
            <div className="min-w-0">
              <h2
                id="hazard-audit-heading"
                className="font-serif text-lg font-bold text-[#14233C]"
              >
                Select Field Capture
              </h2>
              <p className="text-xs text-[#6E6556] mt-0.5">
                On-site documentary captures · Tap to inspect
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#6E6556] whitespace-nowrap shrink-0">
              {allScenarios.length} captures
            </span>
          </div>

          <div className="space-y-2.5">
            {allScenarios.map((scenario) => {
              const isSelected = scenario.id === activeScenario.id;
              const isDispatched = dispatchedTickets.some(
                (t) => t.scenarioId === scenario.id
              );

              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => onSelectScenario(scenario.id)}
                  aria-pressed={isSelected}
                  className={`w-full text-left flex items-center gap-3.5 p-2.5 rounded-[12px] border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#F6F1E7] border-[#B84A27]'
                      : 'bg-[#FFFDF9] border-[#E5DEC9] hover:bg-[#FAF7F0]'
                  }`}
                >
                  <div className="w-24 h-[72px] rounded-[9px] overflow-hidden bg-[#EFE8D8] shrink-0 border border-[#E5DEC9]">
                    {brokenImages[scenario.id] ? (
                      <div className="w-full h-full flex flex-col items-center justify-center text-[#6E6556] p-2 text-center">
                        <Camera className="w-4 h-4 mb-1" aria-hidden="true" />
                        <span className="text-[10px] leading-tight">Field Photo</span>
                      </div>
                    ) : (
                      <img
                        src={scenario.imageUrl}
                        alt={scenario.imageAlt}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({
                            ...prev,
                            [scenario.id]: true,
                          }))
                        }
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-[#6E6556] truncate">
                        {scenario.sector}
                      </span>
                      <SeverityIndicator severity={scenario.severity} />
                    </div>
                    <p className="font-serif text-sm font-bold text-[#14233C] mt-1 truncate">
                      {scenario.title}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-[#6E6556] mt-1">
                      <span>{scenario.capturedAt}</span>
                      {isDispatched ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#1E6B52] font-semibold">
                            Ticket Dispatched
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Inspection Diagnostic Card */}
        <div className="lg:col-span-7 bg-[#FFFDF9] border border-[#E5DEC9] rounded-[16px] overflow-hidden shadow-[0_2px_10px_rgba(20,35,60,0.04)]">
          {analyzing ? (
            <div className="p-6 space-y-5" aria-busy="true">
              <div className="aspect-[16/9] max-h-[260px] w-full rounded-[10px] bg-[#EFE8D8] animate-pulse" />
              <div className="h-6 w-2/3 rounded bg-[#EFE8D8] animate-pulse" />
              <div className="space-y-2">
                <div className="h-4 w-full rounded bg-[#EFE8D8] animate-pulse" />
                <div className="h-4 w-5/6 rounded bg-[#EFE8D8] animate-pulse" />
              </div>
            </div>
          ) : (
            <>
              <div className="relative bg-[#14233C] h-[170px] sm:h-[182px] w-full overflow-hidden">
                {brokenImages[activeScenario.id] ? (
                  <div className="w-full h-full flex flex-col items-center justify-center text-[#D6CFC2] bg-[#14233C] p-6">
                    <Camera className="w-8 h-8 mb-2" aria-hidden="true" />
                    <p className="font-serif text-base font-semibold">
                      {activeScenario.title}
                    </p>
                  </div>
                ) : (
                  <img
                    src={activeScenario.imageUrl}
                    alt={activeScenario.imageAlt}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setBrokenImages((prev) => ({
                        ...prev,
                        [activeScenario.id]: true,
                      }))
                    }
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0D1729]/90 via-[#0D1729]/45 to-transparent px-5 py-3 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#E8C58E] font-medium">
                      {activeScenario.sector} · {activeScenario.capturedAt}
                    </p>
                    <h3 className="font-serif text-lg sm:text-xl font-bold text-[#FFFDF9] mt-0.5">
                      {activeScenario.title}
                    </h3>
                  </div>
                  <SeverityIndicator severity={activeScenario.severity} />
                </div>
              </div>

              <div className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#EFE8D8]">
                  <span className="text-xs text-[#5C5446]">
                    Statutory Norm:{' '}
                    <strong className="text-[#14233C] font-semibold">
                      {activeScenario.dgmsReference}
                    </strong>
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#6E6556]">
                    {activeScenario.coordinates.lat.toFixed(4)}° N,{' '}
                    {activeScenario.coordinates.lng.toFixed(4)}° E
                  </span>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[#14233C] mb-2">
                    Detected Issues (DGMS &amp; MEMC Assessment)
                  </h4>
                  <ul className="space-y-1.5">
                    {activeScenario.detectedIssues.map((issue, index) => (
                      <li
                        key={index}
                        className="flex items-start gap-2.5 text-[13px] text-[#353028] leading-snug"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#B84A27] shrink-0"
                        />
                        <span>{issue}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Warm Shaded Directive Callout */}
                <div className="bg-[#F6F1E7] rounded-[12px] px-4 py-3 space-y-0.5">
                  <p className="text-[11px] font-semibold text-[#9C4221]">
                    Recommended Operational Action
                  </p>
                  <p className="text-[13px] font-medium text-[#14233C] leading-snug">
                    {activeScenario.recommendedAction}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-0.5">
                  <div className="text-xs text-[#5C5446] space-y-0.5">
                    <p>
                      Mode:{' '}
                      <span className="font-semibold text-[#14233C]">
                        {mode === 'offline'
                          ? 'Offline Field Simulation'
                          : 'Live Gemini Vision AI'}
                      </span>
                    </p>
                    {activeScenario.waterSavedLiters > 0 ? (
                      <p className="font-mono tabular-nums text-[#1E6B52] font-semibold">
                        Targeted dispatch saves ~{activeScenario.waterSavedLiters.toLocaleString()} L water
                      </p>
                    ) : activeScenario.finesRecoveredTonnes > 0 ? (
                      <p className="font-mono tabular-nums text-[#9C4221] font-semibold">
                        Estimated recovery: ~{activeScenario.finesRecoveredTonnes} t iron-ore fines
                      </p>
                    ) : (
                      <p>Immediate shift supervisor action logged to compliance dossier</p>
                    )}
                  </div>

                  {dispatchedTicket ? (
                    <div className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-[10px] bg-[#ECFDF5] border border-[#A7F3D0] text-[#1E6B52] text-sm font-semibold whitespace-nowrap shrink-0">
                      <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                      <span>
                        Dispatched ({dispatchedTicket.id} · {dispatchedTicket.dispatchedAt})
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onApproveDispatch(activeScenario)}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-[10px] bg-[#B84A27] hover:bg-[#9C3D1E] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                      <span>Approve &amp; Dispatch Ticket</span>
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
