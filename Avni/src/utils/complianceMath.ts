export type HazardSeverity = 'Critical' | 'Moderate' | 'Compliant';

export interface DispatchedTicket {
  id: string;
  scenarioId: string;
  title: string;
  sector: string;
  severity: HazardSeverity;
  actionSummary: string;
  waterSavedLiters: number;
  finesRecoveredTonnes: number;
  dispatchedAt: string;
}

export interface BioReclamationPrescription {
  slopeAngleDeg: number;
  areaHectares: number;
  stabilizationTier: 'Standard Contour' | 'Reinforced Slope' | 'High-Gradient Geotextile';
  coirMattingRolls: number;
  vetiverSlips: number;
  totalNativeSaplings: number;
  saplingBreakdown: {
    karanj: number;
    sal: number;
    bamboo: number;
  };
  fiveYearCo2Tonnes: number;
  ibmRatingBoostPoints: number;
}

export interface ShiftMetrics {
  zeroHarmScore: number;
  waterSavedKl: number;
  finesRecoveredTonnes: number;
  ticketsDispatched: number;
  criticalResolved: number;
  ibmStarReadiness: number;
}

export function calculateBioReclamation(
  slopeAngleDeg: number,
  areaHectares: number
): BioReclamationPrescription {
  const clampedSlope = Math.min(45, Math.max(15, Math.round(slopeAngleDeg)));
  const clampedArea = Math.min(20, Math.max(1, Number(areaHectares)));

  // Slope severity multiplier: steeper overburden dumps require denser matting and vetiver rows
  const slopeFactor = 1 + Math.max(0, clampedSlope - 15) * 0.035;

  let stabilizationTier: BioReclamationPrescription['stabilizationTier'] = 'Standard Contour';
  if (clampedSlope >= 35) {
    stabilizationTier = 'High-Gradient Geotextile';
  } else if (clampedSlope >= 25) {
    stabilizationTier = 'Reinforced Slope';
  }

  // Coir-matting rolls (approx 100 m2/roll, coverage scales from 45% on gentle slopes to 100% on 45-deg slopes)
  const coverageRatio = Math.min(1, 0.45 + ((clampedSlope - 15) / 30) * 0.55);
  const coirMattingRolls = Math.round(clampedArea * 100 * coverageRatio);

  // Vetiver grass slips (Chrysopogon zizanioides) for contour row soil binding
  const vetiverPerHa = 12000 + Math.round(((clampedSlope - 15) / 30) * 10000);
  const vetiverSlips = Math.round(clampedArea * vetiverPerHa);

  // Native Odisha/Jharkhand species density (1,600 to 2,500 stems/ha)
  const saplingsPerHa = Math.round(1600 * slopeFactor);
  const totalNativeSaplings = Math.round(clampedArea * saplingsPerHa);

  const karanj = Math.round(totalNativeSaplings * 0.4);
  const sal = Math.round(totalNativeSaplings * 0.35);
  const bamboo = totalNativeSaplings - karanj - sal;

  // Estimated 5-year CO2 sequestration (~18.4 tCO2e per ha/yr across mixed native stand over 5 years, adjusted for slope survival)
  const survivalEfficiency = clampedSlope > 35 ? 0.88 : clampedSlope > 25 ? 0.94 : 1.0;
  const fiveYearCo2Tonnes = Number(
    (clampedArea * 92 * survivalEfficiency).toFixed(1)
  );

  // Projected IBM 5-Star Rating boost (Module 3 Environmental & Reclamation points)
  const rawBoost = 1.2 + clampedArea * 0.22 + (clampedSlope >= 28 ? 0.6 : 0.2);
  const ibmRatingBoostPoints = Number(Math.min(6.5, rawBoost).toFixed(1));

  return {
    slopeAngleDeg: clampedSlope,
    areaHectares: Number(clampedArea.toFixed(1)),
    stabilizationTier,
    coirMattingRolls,
    vetiverSlips,
    totalNativeSaplings,
    saplingBreakdown: {
      karanj,
      sal,
      bamboo,
    },
    fiveYearCo2Tonnes,
    ibmRatingBoostPoints,
  };
}

export function computeShiftSummaryMetrics(
  dispatchedTickets: DispatchedTicket[],
  appliedBioPlan: BioReclamationPrescription | null
): ShiftMetrics {
  const baseZeroHarm = 94.2;
  const baseWaterKl = 12.4;
  const baseFinesTonnes = 38.5;
  const baseIbmReadiness = 91.5;

  const extraWaterKl = dispatchedTickets.reduce(
    (sum, ticket) => sum + ticket.waterSavedLiters / 1000,
    0
  );
  const extraFinesTonnes = dispatchedTickets.reduce(
    (sum, ticket) => sum + ticket.finesRecoveredTonnes,
    0
  );
  const criticalResolved = dispatchedTickets.filter(
    (ticket) => ticket.severity === 'Critical'
  ).length;

  const scoreLift = Math.min(4.8, dispatchedTickets.length * 0.9 + criticalResolved * 0.5);
  const bioBoost = appliedBioPlan ? Math.min(4.0, appliedBioPlan.ibmRatingBoostPoints * 0.5) : 0;

  return {
    zeroHarmScore: Number(Math.min(99.8, baseZeroHarm + scoreLift).toFixed(1)),
    waterSavedKl: Number((baseWaterKl + extraWaterKl).toFixed(2)),
    finesRecoveredTonnes: Number((baseFinesTonnes + extraFinesTonnes).toFixed(1)),
    ticketsDispatched: dispatchedTickets.length,
    criticalResolved,
    ibmStarReadiness: Number(Math.min(99.5, baseIbmReadiness + scoreLift * 0.6 + bioBoost).toFixed(1)),
  };
}

export function formatShiftReportText(
  metrics: ShiftMetrics,
  tickets: DispatchedTicket[],
  appliedBioPlan: BioReclamationPrescription | null,
  shiftDateIso: string
): string {
  const lines: string[] = [
    'AVANI - MEMC OPERATIONAL & ENVIRONMENTAL COMPLIANCE REPORT',
    'Tata Steel Limited | Noamundi Iron Ore Mine (West Singhbhum, Jharkhand)',
    'Region: Indian Bureau of Mines (IBM) Bhubaneswar Region | DGMS Chaibasa Zone',
    `Report Generated: ${shiftDateIso}`,
    '========================================================================',
    '',
    '1. EXECUTIVE SHIFT KPI SUMMARY',
    `   - Zero-Harm Compliance Score : ${metrics.zeroHarmScore} / 100`,
    `   - Haul-Road Water Saved      : ${metrics.waterSavedKl} kL`,
    `   - Sub-Grade Fines Recovered  : ${metrics.finesRecoveredTonnes} tonnes`,
    `   - IBM 5-Star Readiness Index : ${metrics.ibmStarReadiness}%`,
    `   - Dispatched Action Tickets  : ${metrics.ticketsDispatched} (${metrics.criticalResolved} Critical resolved)`,
    '',
    '2. ZERO-EFFLUENT & WATER COMPLIANCE',
    '   - Slime Dam Freeboard        : 2.4 m (Safe; >= 1.5 m statutory margin)',
    '   - Check-Dam Turbidity        : 18 NTU (Compliant; <= 25 NTU IBM limit)',
    '   - Process Water Recycled     : 94% closed-loop recovery',
    '',
    '3. DISPATCHED HAZARD & DUST CONTROL TICKETS',
  ];

  if (tickets.length === 0) {
    lines.push('   No corrective tickets dispatched yet in current shift.');
  } else {
    tickets.forEach((t, idx) => {
      lines.push(
        `   ${idx + 1}. [${t.severity.toUpperCase()}] ${t.title} (${t.sector})`
      );
      lines.push(`      Action: ${t.actionSummary}`);
      lines.push(`      Ticket ID: ${t.id} | Dispatched: ${t.dispatchedAt}`);
    });
  }

  lines.push('');
  lines.push('4. OVERBURDEN BIO-RECLAMATION PRESCRIPTION');
  if (appliedBioPlan) {
    lines.push(
      `   - Target Area & Slope        : ${appliedBioPlan.areaHectares} ha @ ${appliedBioPlan.slopeAngleDeg} deg (${appliedBioPlan.stabilizationTier})`
    );
    lines.push(
      `   - Coir-Matting & Vetiver     : ${appliedBioPlan.coirMattingRolls.toLocaleString()} rolls | ${appliedBioPlan.vetiverSlips.toLocaleString()} vetiver slips`
    );
    lines.push(
      `   - Native Saplings            : ${appliedBioPlan.totalNativeSaplings.toLocaleString()} total (Karanj ${appliedBioPlan.saplingBreakdown.karanj.toLocaleString()}, Sal ${appliedBioPlan.saplingBreakdown.sal.toLocaleString()}, Bamboo ${appliedBioPlan.saplingBreakdown.bamboo.toLocaleString()})`
    );
    lines.push(
      `   - 5-Year CO2 Sequestration   : ${appliedBioPlan.fiveYearCo2Tonnes} tCO2e | IBM Boost: +${appliedBioPlan.ibmRatingBoostPoints} pts`
    );
  } else {
    lines.push('   Pending shift engineer lock-in from Bio-Reclamation Planner.');
  }

  lines.push('');
  lines.push('Certified for Shift Handover & IBM MEMC Audit Log.');
  return lines.join('\n');
}
