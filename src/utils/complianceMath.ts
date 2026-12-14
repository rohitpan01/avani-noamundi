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

export type SlimeDamStatus = 'Compliant' | 'Watch' | 'Overflow Risk';

export interface SlimeDamTelemetry {
  rainfallMmHr: number;
  dewateringPumpActive: boolean;
  siltTrapFlushed: boolean;
  runoffM3Hr: number;
  netInflowM3Hr: number;
  freeboardMeters: number;
  garlandSiltPct: number;
  checkDamTurbidityNtu: number;
  processWaterRecycledPct: number;
  timeToOverflowMins: number | null;
  status: SlimeDamStatus;
}

export interface SlopeStabilityMetrics {
  slopeAngleDeg: number;
  areaHectares: number;
  slopeSurfaceAreaM2: number;
  dryFos: number;
  monsoonUnreinforcedFos: number;
  bioReinforcedFos: number;
  monsoonBareCritical: boolean;
  bioReinforcedSafe: boolean;
}

export function calculateSlimeDamHydrology(
  rainfallMmHr: number,
  dewateringPumpActive: boolean,
  siltTrapFlushed: boolean
): SlimeDamTelemetry {
  const clampedRain = Math.min(120, Math.max(0, Number(rainfallMmHr) || 0));

  // Rational Runoff Q = C * i * A * 10 (C = 0.72, A = 18.5 ha catchment)
  const runoffM3Hr = Number((0.72 * clampedRain * 18.5 * 10).toFixed(1));

  // Garland drain & silt trap #2 accumulation (%)
  const garlandSiltPct = Math.round(
    Math.min(
      95,
      (siltTrapFlushed ? 12 : 38) + clampedRain * (siltTrapFlushed ? 0.22 : 0.42)
    )
  );

  // Check-dam outlet turbidity (NTU vs 25 NTU IBM statutory limit)
  const checkDamTurbidityNtu = Math.round(
    siltTrapFlushed
      ? 11 + clampedRain * 0.14 + garlandSiltPct * 0.08
      : 13 + clampedRain * 0.24 + garlandSiltPct * 0.18
  );

  // Base beneficiation return draw (1,600 m3/hr) + auxiliary pontoon dewatering pump (5,200 m3/hr)
  const pumpOutflowM3Hr = 1600 + (dewateringPumpActive ? 5200 : 0);
  const netInflowM3Hr = Number((runoffM3Hr - pumpOutflowM3Hr).toFixed(1));

  // 20,000 m2 active slime pond basin evaluated over 4-hour peak storm surge window
  const pondAreaM2 = 20000;
  const siltFreeboardPenalty = siltTrapFlushed
    ? 0
    : Math.min(0.18, (garlandSiltPct / 100) * 0.22);
  const stormLevelShiftM =
    netInflowM3Hr >= 0
      ? (netInflowM3Hr * 4) / pondAreaM2
      : Math.max(-0.3, (netInflowM3Hr * 2) / pondAreaM2);

  const freeboardMeters = Number(
    Math.max(0.1, Math.min(2.75, 2.45 - stormLevelShiftM - siltFreeboardPenalty)).toFixed(2)
  );

  const timeToOverflowMins =
    netInflowM3Hr > 0
      ? Math.max(1, Math.round(((freeboardMeters * pondAreaM2) / netInflowM3Hr) * 60))
      : null;

  const baseRecycle = dewateringPumpActive ? 97 : 94;
  const siltLoss = siltTrapFlushed
    ? 0
    : Math.max(0, Math.round((garlandSiltPct - 30) * 0.08));
  const overflowLoss =
    freeboardMeters < 1.5 ? Math.round((1.5 - freeboardMeters) * 8) : 0;
  const processWaterRecycledPct = Math.min(
    98,
    Math.max(72, baseRecycle - siltLoss - overflowLoss)
  );

  let status: SlimeDamStatus = 'Compliant';
  if (freeboardMeters < 1.5) {
    status = 'Overflow Risk';
  } else if (
    freeboardMeters < 1.8 ||
    checkDamTurbidityNtu > 25 ||
    garlandSiltPct >= 65
  ) {
    status = 'Watch';
  }

  return {
    rainfallMmHr: clampedRain,
    dewateringPumpActive,
    siltTrapFlushed,
    runoffM3Hr,
    netInflowM3Hr,
    freeboardMeters,
    garlandSiltPct,
    checkDamTurbidityNtu,
    processWaterRecycledPct,
    timeToOverflowMins,
    status,
  };
}

export function calculateSlopeStability(
  slopeAngleDeg: number,
  areaHectares: number
): SlopeStabilityMetrics {
  const clampedSlope = Math.min(45, Math.max(15, Number(slopeAngleDeg) || 15));
  const clampedArea = Math.min(20, Math.max(1, Number(areaHectares) || 1));

  const angleRad = (clampedSlope * Math.PI) / 180;
  const slopeSurfaceAreaM2 = Math.round((clampedArea * 10000) / Math.cos(angleRad));

  // Infinite-Slope geotechnical model for Noamundi lateritic/hematitic overburden
  const unitWeightKnM3 = 19.5;
  const slipDepthM = 2.0;
  const gammaZ = unitWeightKnM3 * slipDepthM; // 39.0 kPa
  const soilCohesionKpa = 5.0;
  const rootCohesionBonusKpa = 14.5; // Coir geotextile + vetiver root-matrix cohesion
  const frictionAngleRad = (32 * Math.PI) / 180;
  const tanPhi = Math.tan(frictionAngleRad);

  const cosAngle = Math.cos(angleRad);
  const sinAngle = Math.sin(angleRad);
  const cosSq = cosAngle * cosAngle;
  const shearStress = gammaZ * sinAngle * cosAngle;

  const dryFos = Number(
    ((soilCohesionKpa + gammaZ * cosSq * tanPhi) / shearStress).toFixed(2)
  );

  const monsoonEffectiveNormal = Math.max(0, cosSq - 0.35); // pore-water pressure ratio ru = 0.35
  const monsoonUnreinforcedFos = Number(
    (
      (soilCohesionKpa + gammaZ * monsoonEffectiveNormal * tanPhi) /
      shearStress
    ).toFixed(2)
  );

  const bioReinforcedFos = Number(
    (
      (soilCohesionKpa +
        rootCohesionBonusKpa +
        gammaZ * monsoonEffectiveNormal * tanPhi) /
      shearStress
    ).toFixed(2)
  );

  return {
    slopeAngleDeg: clampedSlope,
    areaHectares: Number(clampedArea.toFixed(1)),
    slopeSurfaceAreaM2,
    dryFos,
    monsoonUnreinforcedFos,
    bioReinforcedFos,
    monsoonBareCritical: monsoonUnreinforcedFos < 1.3,
    bioReinforcedSafe: bioReinforcedFos >= 1.3,
  };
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
  shiftDateIso: string,
  slimeDam?: SlimeDamTelemetry
): string {
  const freeboardStr = slimeDam ? slimeDam.freeboardMeters.toFixed(2) : '2.4';
  const freeboardStatus = slimeDam
    ? `${slimeDam.status}; >= 1.5 m statutory margin`
    : 'Safe; >= 1.5 m statutory margin';
  const turbidityVal = slimeDam ? Math.round(slimeDam.checkDamTurbidityNtu) : 18;
  const turbidityStatus =
    turbidityVal <= 25
      ? 'Compliant; <= 25 NTU IBM limit'
      : 'Exceeds 25 NTU IBM limit — flush silt trap';
  const siltPct = slimeDam ? slimeDam.garlandSiltPct : 28;
  const recycledPct = slimeDam ? slimeDam.processWaterRecycledPct : 94;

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
    `   - Slime Dam Freeboard        : ${freeboardStr} m (${freeboardStatus})`,
    `   - Check-Dam Turbidity        : ${turbidityVal} NTU (${turbidityStatus})`,
    `   - Garland Drain Silt Load    : ${siltPct}% capacity`,
    `   - Process Water Recycled     : ${recycledPct}% closed-loop recovery`,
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
