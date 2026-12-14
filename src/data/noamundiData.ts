import type { HazardSeverity } from '../utils/complianceMath';

export interface HazardScenario {
  id: string;
  title: string;
  shortLabel: string;
  sector: string;
  capturedAt: string;
  imageUrl: string;
  imageAlt: string;
  severity: HazardSeverity;
  dgmsReference: string;
  detectedIssues: string[];
  recommendedAction: string;
  ticketLabel: string;
  waterSavedLiters: number;
  finesRecoveredTonnes: number;
  coordinates: { lat: number; lng: number };
}

export type MineZoneCategory =
  | 'excavation'
  | 'dust'
  | 'water'
  | 'reclamation';

export interface MineZonePin {
  id: string;
  name: string;
  code: string;
  category: MineZoneCategory;
  categoryLabel: string;
  position: { lat: number; lng: number };
  status: 'Nominal' | 'Attention' | 'Action Dispatched';
  dustPm10: number;
  waterFreeboardM: number | null;
  slopeStability: string;
  sprinklerStatus: string;
  notes: string;
}

export const NOAMUNDI_MINE_CENTER = {
  lat: 22.155,
  lng: 85.515,
};

export const HAZARD_SCENARIOS: HazardScenario[] = [
  {
    id: 'sector-b-dust',
    title: 'Sector B Haul Road — Fugitive Dust',
    shortLabel: 'Sector B Haul Road',
    sector: 'Sector B Primary Haulage',
    capturedAt: '08:14 IST · Shift A',
    imageUrl: '/src/assets/images/noamundi_haul_road_dust_wide_1797257719707.jpg',
    imageAlt:
      '100-ton dump truck moving along dry red lateritic haul road at Noamundi kicking up fugitive iron ore dust',
    severity: 'Critical',
    dgmsReference: 'MMR 1961 Reg. 123 & IBM Dust Threshold (PM10 > 100 µg/m³)',
    detectedIssues: [
      'Visible heavy fugitive red-lateritic dust plume behind 100T dump truck reducing haul-road sightline under 25 m.',
      'Haul road crust moisture depleted below 4% threshold in high-traffic Sector B gradient.',
      'Elevated respirable silica/iron-fines exposure risk near roadside spotter station.',
    ],
    recommendedAction:
      'Dispatch Water Sprinkler #04 to Sector B — saves ~1,800 L vs scheduled blind spraying.',
    ticketLabel: 'Dispatch Sprinkler #04 · Sector B',
    waterSavedLiters: 1800,
    finesRecoveredTonnes: 0,
    coordinates: { lat: 22.1572, lng: 85.5138 },
  },
  {
    id: 'bench-4-bund',
    title: 'Bench 4 South — Missing Safety Bund',
    shortLabel: 'Bench 4 South Edge',
    sector: 'Hill 2 · Excavation Bench 4',
    capturedAt: '08:38 IST · Shift A',
    imageUrl: '/src/assets/images/noamundi_bench_safety_bund_wide_1797257719076.jpg',
    imageAlt:
      'Steep red iron ore terraced mining bench edge lacking an earthen safety berm along the outer haul edge',
    severity: 'Critical',
    dgmsReference: 'DGMS Circular (Tech) 02/2018 & MMR 1961 Reg. 106',
    detectedIssues: [
      'Outer bench crest lacks mandatory earthen safety berm (minimum height >= wheel radius of largest dumper, 1.2 m).',
      'Exposed 12 m vertical bench drop-off directly adjacent to active haulage turn.',
      'Loose fractured hematite boulders present along outer shoulder edge.',
    ],
    recommendedAction:
      'Suspend outer-lane haulage immediately and deploy Motor Grader #02 + Loader to build 1.3 m compacted berm.',
    ticketLabel: 'Barricade Edge & Build 1.3 m Berm',
    waterSavedLiters: 0,
    finesRecoveredTonnes: 0,
    coordinates: { lat: 22.1525, lng: 85.5184 },
  },
  {
    id: 'crusher-ppe',
    title: 'Crusher Plant Gate — PPE Violation',
    shortLabel: 'Crusher Plant Gate',
    sector: 'Primary Jaw Crusher & Conveyor Bay',
    capturedAt: '09:02 IST · Shift A',
    imageUrl: '/src/assets/images/noamundi_crusher_ppe_wide_1797257721668.jpg',
    imageAlt:
      'Mine worker standing near primary crusher iron ore conveyor belt without reflective high-visibility vest or safety helmet',
    severity: 'Moderate',
    dgmsReference: 'DGMS Circular 36/1972 & Mines Rules 1955 (Mandatory PPE Zone)',
    detectedIssues: [
      'Technician inside active conveyor transfer perimeter without EN-397 chin-strap safety helmet.',
      'Missing Class-2 high-visibility fluorescent reflective vest near moving haul/conveyor corridor.',
      'Worker positioned within 1.5 m of unguarded return-idler inspection gate.',
    ],
    recommendedAction:
      'Issue immediate PPE stand-down at Crusher Gate, log Shift Supervisor safety briefing, and verify vest/helmet issue.',
    ticketLabel: 'Enforce PPE Stand-Down & Log Briefing',
    waterSavedLiters: 0,
    finesRecoveredTonnes: 0,
    coordinates: { lat: 22.1594, lng: 85.5109 },
  },
  {
    id: 'garland-drain-silt',
    title: 'Garland Drain #3 — Pre-Monsoon Silt',
    shortLabel: 'Garland Drain #3',
    sector: 'East Overburden Dump Toe',
    capturedAt: '09:27 IST · Shift A',
    imageUrl: '/src/assets/images/noamundi_garland_drain_wide_1797257721444.jpg',
    imageAlt:
      'Stone-pitched garland drainage channel along overburden dump toe partially obstructed by red iron ore silt',
    severity: 'Moderate',
    dgmsReference: 'IBM Environmental Compliance & Zero-Runoff Garland Check Protocol',
    detectedIssues: [
      'Stone-pitched garland drain channel 45% obstructed by eroded red ferruginous silt and loose overburden.',
      'Reduced hydraulic flow capacity poses overflow risk into downstream check dam during pre-monsoon showers.',
      'Recoverable high-iron slime/silt fines trapped in 35 m toe section.',
    ],
    recommendedAction:
      'Deploy Desilting Crew & Mini-Excavator to clear 35 m drain stretch; route recovered ~4.2 t fines to beneficiation stockpile.',
    ticketLabel: 'Dispatch Desilting Crew & Recover Fines',
    waterSavedLiters: 450,
    finesRecoveredTonnes: 4.2,
    coordinates: { lat: 22.1508, lng: 85.5221 },
  },
];

export const NOAMUNDI_MAP_PINS: MineZonePin[] = [
  {
    id: 'pin-hill1-bench',
    name: 'Hill 1 — Active Excavation Bench 3',
    code: 'H1-B3',
    category: 'excavation',
    categoryLabel: 'Active Excavation Bench',
    position: { lat: 22.1592, lng: 85.5168 },
    status: 'Nominal',
    dustPm10: 78,
    waterFreeboardM: null,
    slopeStability: 'Stable (FoS 1.48)',
    sprinklerStatus: 'Fog Cannon #02 Standby',
    notes: '12 m bench height, 1.4 m compacted safety berm verified at Shift A start.',
  },
  {
    id: 'pin-hill2-bench4',
    name: 'Hill 2 — Bench 4 South Edge',
    code: 'H2-B4',
    category: 'excavation',
    categoryLabel: 'Active Excavation Bench',
    position: { lat: 22.1512, lng: 85.5176 },
    status: 'Attention',
    dustPm10: 94,
    waterFreeboardM: null,
    slopeStability: 'Berm Deficit Flagged',
    sprinklerStatus: 'Grader #02 Assigned',
    notes: 'Outer edge berm reconstruction required before night shift haulage.',
  },
  {
    id: 'pin-sector-b-dust',
    name: 'Sector B Haul Road Hotspot',
    code: 'HR-SB',
    category: 'dust',
    categoryLabel: 'Haul Road Dust Hotspot',
    position: { lat: 22.1548, lng: 85.5132 },
    status: 'Action Dispatched',
    dustPm10: 142,
    waterFreeboardM: null,
    slopeStability: 'Nominal (8% Grade)',
    sprinklerStatus: 'Sprinkler #04 En Route',
    notes: 'High-traffic 100T dumper corridor. Targeted misting saves ~1,800 L/cycle.',
  },
  {
    id: 'pin-crusher-station',
    name: 'Primary Crusher & Water Fill Bay',
    code: 'CR-01',
    category: 'dust',
    categoryLabel: 'Crusher & Tanker Bay',
    position: { lat: 22.1608, lng: 85.5082 },
    status: 'Nominal',
    dustPm10: 86,
    waterFreeboardM: null,
    slopeStability: 'Structural Pad OK',
    sprinklerStatus: 'Fixed Dry-Fog Active',
    notes: 'Primary tanker refill hydrant (recycled slime pond return water).',
  },
  {
    id: 'pin-slime-pond',
    name: 'Main Slime Pond #1 (Zero-Effluent)',
    code: 'SP-01',
    category: 'water',
    categoryLabel: 'Slime Pond & Check Dam',
    position: { lat: 22.1482, lng: 85.5088 },
    status: 'Nominal',
    dustPm10: 41,
    waterFreeboardM: 2.4,
    slopeStability: 'Embankment Safe (FoS 1.62)',
    sprinklerStatus: '94% Return Pump Active',
    notes: 'Freeboard 2.4 m exceeds 1.5 m statutory safety margin. Zero external discharge.',
  },
  {
    id: 'pin-check-dam-3',
    name: 'Garland Check Dam #3',
    code: 'CD-03',
    category: 'water',
    categoryLabel: 'Slime Pond & Check Dam',
    position: { lat: 22.1496, lng: 85.5228 },
    status: 'Attention',
    dustPm10: 52,
    waterFreeboardM: 1.9,
    slopeStability: 'Gabion Wall Nominal',
    sprinklerStatus: 'Desilting Crew Scheduled',
    notes: 'Outlet turbidity 18 NTU (within 25 NTU IBM norm); toe drain silt clearing queued.',
  },
  {
    id: 'pin-ob-bioreclaim',
    name: 'North OB Dump — Bio-Reclaimed Zone',
    code: 'OB-N1',
    category: 'reclamation',
    categoryLabel: 'Bio-Reclaimed OB Dump',
    position: { lat: 22.1628, lng: 85.5218 },
    status: 'Nominal',
    dustPm10: 36,
    waterFreeboardM: null,
    slopeStability: 'Vetiver Bound (26°)',
    sprinklerStatus: 'Drip Irrigation Off-Peak',
    notes: '6.5 ha terraced with coir geotextile, vetiver grass, Karanj & Bamboo.',
  },
];

export const ZERO_EFFLUENT_METRICS = [
  {
    id: 'freeboard',
    label: 'Slime Dam Freeboard',
    value: '2.4 m',
    benchmark: 'Statutory floor: >= 1.5 m',
    status: 'Safe Margin',
  },
  {
    id: 'turbidity',
    label: 'Check-Dam Turbidity',
    value: '18 NTU',
    benchmark: 'IBM discharge limit: <= 25 NTU',
    status: 'Within IBM Limit',
  },
  {
    id: 'recycled',
    label: 'Recycled Process Water',
    value: '94%',
    benchmark: 'Closed-loop beneficiation return',
    status: 'Zero-Effluent Active',
  },
];
