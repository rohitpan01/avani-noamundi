import { jsPDF } from 'jspdf';
import type {
  BioReclamationPrescription,
  DispatchedTicket,
  ShiftMetrics,
  SlimeDamTelemetry,
} from './complianceMath';

export interface RouteDispatchEntry {
  id: string;
  vehicleRole: string;
  fromName: string;
  toName: string;
  distanceText: string;
  dispatchedAt: string;
}

async function loadLogoDataUrl(src: string): Promise<string | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Logo load failed'));
      img.src = src;
    });

    const size = Math.min(img.naturalWidth, img.naturalHeight);
    if (!size) return null;

    // Minimal outer trim for the full-bleed circular emblem before circular clipping
    const cropMargin = Math.round(size * 0.03);
    const cropSize = Math.max(32, size - cropMargin * 2);
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.beginPath();
    ctx.arc(128, 128, 128, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(
      img,
      cropMargin,
      cropMargin,
      cropSize,
      cropSize,
      0,
      0,
      256,
      256
    );
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export async function generateShiftCompliancePdf(params: {
  metrics: ShiftMetrics;
  dispatchedTickets: DispatchedTicket[];
  appliedBioPlan: BioReclamationPrescription | null;
  routeDispatchLogs: RouteDispatchEntry[];
  shiftTimestamp: string;
  slimeDam?: SlimeDamTelemetry;
}): Promise<void> {
  const {
    metrics,
    dispatchedTickets,
    appliedBioPlan,
    routeDispatchLogs,
    shiftTimestamp,
    slimeDam,
  } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;
  let y = 36;

  function ensureSpace(requiredHeight: number) {
    if (y + requiredHeight > pageHeight - 52) {
      doc.addPage();
      y = 42;
    }
  }

  // Deep Midnight Navy Masthead Banner
  doc.setFillColor(20, 35, 60); // #14233C
  doc.roundedRect(margin, y, contentWidth, 74, 8, 8, 'F');

  const logoDataUrl = await loadLogoDataUrl('/assets/aistudio/image_4b525832.png');
  if (logoDataUrl) {
    doc.setFillColor(250, 247, 240);
    doc.circle(margin + 36, y + 37, 22, 'F');
    doc.addImage(logoDataUrl, 'PNG', margin + 15, y + 16, 42, 42);
  }

  const textStartX = logoDataUrl ? margin + 70 : margin + 20;
  doc.setTextColor(232, 197, 142); // #E8C58E
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(
    'TATA STEEL · IBM BHUBANESWAR REGION · DGMS CHAIBASA ZONE',
    textStartX,
    y + 22
  );

  doc.setTextColor(255, 253, 249); // #FFFDF9
  doc.setFont('times', 'bold');
  doc.setFontSize(20);
  doc.text('Avani — Shift Compliance Report', textStartX, y + 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(214, 207, 194);
  doc.text(
    `Noamundi Iron Ore Mine (West Singhbhum, Jharkhand) · ${shiftTimestamp}`,
    textStartX,
    y + 60
  );

  y += 92;

  // Section 1: Executive Shift KPIs (4 cards in a row)
  doc.setTextColor(20, 35, 60);
  doc.setFont('times', 'bold');
  doc.setFontSize(12.5);
  doc.text('1. Executive Shift KPI Summary', margin, y);
  y += 12;

  const kpiGap = 10;
  const kpiWidth = (contentWidth - kpiGap * 3) / 4;
  const kpis = [
    {
      label: 'Zero-Harm Score',
      value: `${metrics.zeroHarmScore} / 100`,
      sub: `${metrics.criticalResolved} critical resolved`,
      color: [30, 107, 82] as const,
    },
    {
      label: 'Water Saved',
      value: `${metrics.waterSavedKl} kL`,
      sub: 'Targeted misting',
      color: [184, 74, 39] as const,
    },
    {
      label: 'Fines Recovered',
      value: `${metrics.finesRecoveredTonnes} t`,
      sub: 'Drain & pond recovery',
      color: [20, 35, 60] as const,
    },
    {
      label: 'IBM 5-Star Index',
      value: `${metrics.ibmStarReadiness}%`,
      sub: 'MEMC readiness',
      color: [20, 35, 60] as const,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (kpiWidth + kpiGap);
    doc.setFillColor(246, 241, 231); // #F6F1E7
    doc.setDrawColor(229, 222, 201); // #E5DEC9
    doc.roundedRect(x, y, kpiWidth, 62, 6, 6, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(92, 84, 70);
    doc.text(kpi.label, x + 9, y + 16);

    doc.setFont('times', 'bold');
    doc.setFontSize(14.5);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.value, x + 9, y + 37);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(110, 101, 86);
    doc.text(kpi.sub, x + 9, y + 52);
  });

  y += 84;

  // Section 2: Zero-Effluent & Water Compliance
  ensureSpace(78);
  doc.setTextColor(20, 35, 60);
  doc.setFont('times', 'bold');
  doc.setFontSize(12.5);
  doc.text('2. Zero-Effluent & Water Compliance Baselines', margin, y);
  y += 12;

  const freeboardLabel = slimeDam ? slimeDam.freeboardMeters.toFixed(2) : '2.4';
  const turbidityVal = slimeDam ? Math.round(slimeDam.checkDamTurbidityNtu) : 18;
  const siltPct = slimeDam ? slimeDam.garlandSiltPct : 28;
  const recycledPct = slimeDam ? slimeDam.processWaterRecycledPct : 94;
  const slimeStatus = slimeDam ? slimeDam.status : 'Compliant';

  doc.setFillColor(255, 253, 249);
  doc.setDrawColor(229, 222, 201);
  doc.roundedRect(margin, y, contentWidth, 44, 6, 6, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  if (slimeDam && slimeDam.status === 'Overflow Risk') {
    doc.setTextColor(185, 28, 28);
  } else if (slimeDam && slimeDam.status === 'Watch') {
    doc.setTextColor(180, 83, 9);
  } else {
    doc.setTextColor(30, 107, 82);
  }
  doc.text(
    `Slime Dam Freeboard: ${freeboardLabel} m (${slimeStatus}; >= 1.5 m)`,
    margin + 12,
    y + 18
  );
  doc.text(
    `Check-Dam Turbidity: ${turbidityVal} NTU (<= 25 NTU IBM)`,
    margin + 255,
    y + 18
  );
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(53, 48, 40);
  doc.text(
    `Garland Drain Silt: ${siltPct}% · Recycled Process Water: ${recycledPct}% closed-loop return`,
    margin + 12,
    y + 34
  );

  y += 64;

  // Section 3: Dispatched Corrective Tickets
  ensureSpace(64);
  doc.setTextColor(20, 35, 60);
  doc.setFont('times', 'bold');
  doc.setFontSize(12.5);
  doc.text(
    `3. Corrective Hazard & Dust Tickets Dispatched (${dispatchedTickets.length})`,
    margin,
    y
  );
  y += 12;

  if (dispatchedTickets.length === 0) {
    doc.setFillColor(246, 241, 231);
    doc.setDrawColor(229, 222, 201);
    doc.roundedRect(margin, y, contentWidth, 34, 6, 6, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(92, 84, 70);
    doc.text(
      'No corrective tickets dispatched yet in Shift A.',
      margin + 12,
      y + 21
    );
    y += 50;
  } else {
    dispatchedTickets.forEach((ticket) => {
      const actionLines = doc.splitTextToSize(
        `Action: ${ticket.actionSummary}`,
        contentWidth - 24
      ) as string[];
      const boxHeight = 36 + actionLines.length * 12;
      ensureSpace(boxHeight + 8);

      doc.setFillColor(255, 253, 249);
      doc.setDrawColor(229, 222, 201);
      doc.roundedRect(margin, y, contentWidth, boxHeight, 6, 6, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(20, 35, 60);
      doc.text(`${ticket.id} · ${ticket.title}`, margin + 12, y + 16);

      doc.setFontSize(8.5);
      if (ticket.severity === 'Critical') {
        doc.setTextColor(185, 28, 28);
      } else if (ticket.severity === 'Moderate') {
        doc.setTextColor(180, 83, 9);
      } else {
        doc.setTextColor(30, 107, 82);
      }
      doc.text(
        `${ticket.severity.toUpperCase()} · ${ticket.dispatchedAt}`,
        margin + contentWidth - 12,
        y + 16,
        { align: 'right' }
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(110, 101, 86);
      doc.text(ticket.sector, margin + 12, y + 29);

      doc.setTextColor(53, 48, 40);
      doc.text(actionLines, margin + 12, y + 42);

      y += boxHeight + 8;
    });
    y += 8;
  }

  // Section 4: Bio-Reclamation Commitment
  ensureSpace(84);
  doc.setTextColor(20, 35, 60);
  doc.setFont('times', 'bold');
  doc.setFontSize(12.5);
  doc.text('4. Overburden Bio-Reclamation Commitment', margin, y);
  y += 12;

  doc.setFillColor(246, 241, 231);
  doc.setDrawColor(229, 222, 201);
  if (appliedBioPlan) {
    doc.roundedRect(margin, y, contentWidth, 56, 6, 6, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(20, 35, 60);
    doc.text(
      `${appliedBioPlan.areaHectares} ha @ ${appliedBioPlan.slopeAngleDeg}° (${appliedBioPlan.stabilizationTier})`,
      margin + 12,
      y + 18
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(53, 48, 40);
    doc.text(
      `Coir-Matting: ${appliedBioPlan.coirMattingRolls.toLocaleString()} rolls · Vetiver Slips: ${appliedBioPlan.vetiverSlips.toLocaleString()} slips`,
      margin + 12,
      y + 33
    );
    doc.text(
      `Native Saplings: ${appliedBioPlan.totalNativeSaplings.toLocaleString()} (Karanj ${appliedBioPlan.saplingBreakdown.karanj.toLocaleString()}, Sal ${appliedBioPlan.saplingBreakdown.sal.toLocaleString()}, Bamboo ${appliedBioPlan.saplingBreakdown.bamboo.toLocaleString()}) · 5-Yr CO2: ${appliedBioPlan.fiveYearCo2Tonnes} tCO2e (+${appliedBioPlan.ibmRatingBoostPoints} IBM pts)`,
      margin + 12,
      y + 47
    );
    y += 72;
  } else {
    doc.roundedRect(margin, y, contentWidth, 34, 6, 6, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(92, 84, 70);
    doc.text(
      'Default slope prescription pending lock-in from Slime Pond & Bio-Reclamation tab.',
      margin + 12,
      y + 21
    );
    y += 50;
  }

  // Section 5: Fleet Dispatch Routes
  ensureSpace(64);
  doc.setTextColor(20, 35, 60);
  doc.setFont('times', 'bold');
  doc.setFontSize(12.5);
  doc.text(`5. Fleet & Tanker Dispatch Routes (${routeDispatchLogs.length})`, margin, y);
  y += 12;

  if (routeDispatchLogs.length === 0) {
    doc.setFillColor(246, 241, 231);
    doc.setDrawColor(229, 222, 201);
    doc.roundedRect(margin, y, contentWidth, 34, 6, 6, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(92, 84, 70);
    doc.text(
      'No tanker or supervisor dispatch routes calculated yet in Live Map & Fleet Dispatch.',
      margin + 12,
      y + 21
    );
    y += 48;
  } else {
    routeDispatchLogs.slice(0, 6).forEach((route) => {
      ensureSpace(34);
      doc.setFillColor(255, 253, 249);
      doc.setDrawColor(229, 222, 201);
      doc.roundedRect(margin, y, contentWidth, 28, 5, 5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(20, 35, 60);
      doc.text(
        `${route.vehicleRole}: ${route.fromName} -> ${route.toName}`,
        margin + 12,
        y + 17
      );

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(184, 74, 39);
      doc.text(
        `${route.distanceText} · ${route.dispatchedAt}`,
        margin + contentWidth - 12,
        y + 17,
        { align: 'right' }
      );
      y += 34;
    });
  }

  // Footer across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(229, 222, 201);
    doc.line(margin, pageHeight - 36, pageWidth - margin, pageHeight - 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(110, 101, 86);
    doc.text(
      'Avani · Certified for Shift Handover & IBM MEMC Compliance Audit · Noamundi Iron Ore Mine',
      margin,
      pageHeight - 22
    );
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 22,
      { align: 'right' }
    );
  }

  doc.save('Avani-Shift-Compliance-Report.pdf');
}
