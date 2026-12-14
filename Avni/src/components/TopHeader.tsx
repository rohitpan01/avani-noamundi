import {
  ClipboardList,
  Compass,
  FileCheck2,
  ShieldAlert,
  Sparkles,
  Sprout,
  WifiOff,
} from 'lucide-react';

export type WorkspaceMode = 'offline' | 'live';
export type DashboardTab = 'audit' | 'map' | 'reclamation' | 'summary';

interface TopHeaderProps {
  mode: WorkspaceMode;
  onModeChange: (mode: WorkspaceMode) => void;
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  dispatchedCount: number;
}

const TABS: Array<{ id: DashboardTab; label: string; icon: typeof ShieldAlert }> = [
  { id: 'audit', label: 'Field Hazard & Dust Audit', icon: ShieldAlert },
  { id: 'map', label: 'Live Map & Fleet Dispatch', icon: Compass },
  { id: 'reclamation', label: 'Slime Pond & Bio-Reclamation', icon: Sprout },
  { id: 'summary', label: 'Shift Compliance Summary', icon: FileCheck2 },
];

export function TopHeader({
  mode,
  onModeChange,
  activeTab,
  onTabChange,
  dispatchedCount,
}: TopHeaderProps) {
  return (
    <header className="bg-[#FFFDF9] border-b border-[#E5DEC9] no-print">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 py-3.5">
          {/* Brand Masthead */}
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full overflow-hidden p-0 shrink-0 shadow-xs">
              <img
                src="/assets/aistudio/image_4b525832.png"
                alt="Avani operational compliance emblem"
                className="w-full h-full rounded-full object-cover object-center"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-serif text-xl sm:text-[23px] font-bold tracking-tight text-[#14233C] leading-tight">
                Avani
              </h1>
              <p className="text-[11px] sm:text-xs text-[#9C4221] font-medium mt-0.5 leading-snug sm:truncate">
                MEMC Operational &amp; Environmental Compliance Portal · Noamundi Iron Ore Mine
              </p>
            </div>
          </div>

          {/* Warm Framed Mode Selector */}
          <div
            role="group"
            aria-label="Inspection processing mode"
            className="flex flex-col sm:inline-flex sm:flex-row items-stretch sm:items-center p-1 bg-[#F4EFE4] border border-[#E5DEC9] rounded-[12px] w-full sm:w-auto lg:self-auto shrink-0 gap-1 sm:gap-0"
          >
            <button
              type="button"
              onClick={() => onModeChange('offline')}
              aria-pressed={mode === 'offline'}
              className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-[9px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'offline'
                  ? 'bg-[#FFFDF9] text-[#14233C] border border-[#DFD6C2] shadow-xs'
                  : 'text-[#5C5446] hover:text-[#14233C]'
              }`}
            >
              <WifiOff className="w-3.5 h-3.5 text-[#B84A27] shrink-0" aria-hidden="true" />
              <span>Offline Field Simulation (Demo Safe)</span>
            </button>
            <button
              type="button"
              onClick={() => onModeChange('live')}
              aria-pressed={mode === 'live'}
              className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-[9px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'live'
                  ? 'bg-[#B84A27] text-white shadow-xs'
                  : 'text-[#5C5446] hover:text-[#14233C]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Live Gemini Vision AI</span>
            </button>
          </div>
        </div>

        {/* Editorial Navigation Strip */}
        <nav
          aria-label="Primary operational views"
          role="tablist"
          className="grid grid-cols-2 sm:flex sm:flex-wrap lg:flex-nowrap items-stretch sm:items-center gap-1.5 sm:gap-2 pb-2.5 pt-0.5"
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.id)}
                className={`inline-flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 min-h-[40px] text-[11px] sm:text-sm font-semibold rounded-[9px] transition-colors sm:whitespace-nowrap shrink-0 cursor-pointer text-left leading-tight ${
                  isActive
                    ? 'bg-[#B84A27] text-white shadow-xs'
                    : 'text-[#4E473B] bg-[#F8F4EA] sm:bg-transparent hover:text-[#14233C] hover:bg-[#F4EFE4]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                <span className="truncate sm:overflow-visible">{tab.label}</span>
                {tab.id === 'summary' && dispatchedCount > 0 ? (
                  <span
                    className={`ml-0.5 inline-flex items-center gap-1 text-xs font-mono tabular-nums shrink-0 ${
                      isActive ? 'text-amber-100' : 'text-[#B84A27]'
                    }`}
                  >
                    <ClipboardList className="w-3 h-3" aria-hidden="true" />
                    {dispatchedCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
