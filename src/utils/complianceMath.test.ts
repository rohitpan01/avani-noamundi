import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBioReclamation,
  computeShiftSummaryMetrics,
  formatShiftReportText,
  type DispatchedTicket,
} from './complianceMath';

test('calculateBioReclamation clamps inputs and scales prescription with slope and area', () => {
  const gentle = calculateBioReclamation(15, 2);
  const steep = calculateBioReclamation(40, 2);

  assert.equal(gentle.slopeAngleDeg, 15);
  assert.equal(gentle.areaHectares, 2);
  assert.equal(gentle.stabilizationTier, 'Standard Contour');
  assert.equal(steep.stabilizationTier, 'High-Gradient Geotextile');

  assert.ok(steep.coirMattingRolls > gentle.coirMattingRolls);
  assert.ok(steep.vetiverSlips > gentle.vetiverSlips);
  assert.ok(steep.totalNativeSaplings > gentle.totalNativeSaplings);

  // Sapling breakdown sums exactly to totalNativeSaplings
  const sum =
    steep.saplingBreakdown.karanj +
    steep.saplingBreakdown.sal +
    steep.saplingBreakdown.bamboo;
  assert.equal(sum, steep.totalNativeSaplings);

  // Clamping out-of-range inputs
  const clampedLow = calculateBioReclamation(5, 0);
  const clampedHigh = calculateBioReclamation(60, 50);
  assert.equal(clampedLow.slopeAngleDeg, 15);
  assert.equal(clampedLow.areaHectares, 1);
  assert.equal(clampedHigh.slopeAngleDeg, 45);
  assert.equal(clampedHigh.areaHectares, 20);
});

test('computeShiftSummaryMetrics updates water saved, fines, and Zero-Harm score on dispatch', () => {
  const emptyMetrics = computeShiftSummaryMetrics([], null);
  assert.equal(emptyMetrics.ticketsDispatched, 0);
  assert.equal(emptyMetrics.waterSavedKl, 12.4);
  assert.equal(emptyMetrics.finesRecoveredTonnes, 38.5);

  const tickets: DispatchedTicket[] = [
    {
      id: 'TKT-101',
      scenarioId: 'haul-dust',
      title: 'Sector B Haul Road — Fugitive Dust',
      sector: 'Sector B Haulage',
      severity: 'Critical',
      actionSummary: 'Dispatch Water Sprinkler #04 to Sector B',
      waterSavedLiters: 1800,
      finesRecoveredTonnes: 0,
      dispatchedAt: '09:15 IST',
    },
    {
      id: 'TKT-102',
      scenarioId: 'garland-silt',
      title: 'Garland Drain #3 — Pre-Monsoon Silt',
      sector: 'East OB Dump Toe',
      severity: 'Moderate',
      actionSummary: 'Deploy desilting crew & recover iron-rich silt fines',
      waterSavedLiters: 0,
      finesRecoveredTonnes: 4.5,
      dispatchedAt: '09:42 IST',
    },
  ];

  const bioPlan = calculateBioReclamation(30, 5);
  const updated = computeShiftSummaryMetrics(tickets, bioPlan);

  assert.equal(updated.ticketsDispatched, 2);
  assert.equal(updated.criticalResolved, 1);
  assert.equal(updated.waterSavedKl, 14.2);
  assert.equal(updated.finesRecoveredTonnes, 43.0);
  assert.ok(updated.zeroHarmScore > emptyMetrics.zeroHarmScore);
  assert.ok(updated.ibmStarReadiness > emptyMetrics.ibmStarReadiness);
});

test('formatShiftReportText includes mine header, KPIs, and dispatched ticket log', () => {
  const tickets: DispatchedTicket[] = [
    {
      id: 'TKT-204',
      scenarioId: 'bench-bund',
      title: 'Bench 4 South — Missing Safety Bund',
      sector: 'Hill 2 Bench 4',
      severity: 'Critical',
      actionSummary: 'Halt edge tipping & construct 1.2 m earthen safety berm',
      waterSavedLiters: 0,
      finesRecoveredTonnes: 0,
      dispatchedAt: '10:05 IST',
    },
  ];
  const metrics = computeShiftSummaryMetrics(tickets, null);
  const report = formatShiftReportText(metrics, tickets, null, '2026-12-10 10:15 IST');

  assert.match(report, /AVANI/);
  assert.match(report, /Noamundi Iron Ore Mine/i);
  assert.match(report, /TKT-204/);
  assert.match(report, /Bench 4 South/);
  assert.match(report, /Slime Dam Freeboard\s*:\s*2\.4 m/);
});
