import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Droplets,
  Gauge,
  Globe,
  Layers,
  LocateFixed,
  Minus,
  Mountain,
  Navigation,
  Plus,
  Route as RouteIcon,
  Trees,
  Truck,
  Wind,
} from 'lucide-react';
import {
  NOAMUNDI_MAP_PINS,
  NOAMUNDI_MINE_CENTER,
  type MineZoneCategory,
  type MineZonePin,
} from '../data/noamundiData';
import type { WorkspaceMode } from './TopHeader';

interface RouteResultInfo {
  distanceLabel: string;
  durationLabel: string;
  modeNote: string;
}

interface NoamundiMapTabProps {
  mode: WorkspaceMode;
  targetPinId?: string | null;
  onRouteDispatched: (log: {
    id: string;
    vehicleRole: string;
    fromName: string;
    toName: string;
    distanceText: string;
    dispatchedAt: string;
  }) => void;
}

const CATEGORY_FILTERS: Array<{ id: 'all' | MineZoneCategory; label: string }> = [
  { id: 'all', label: 'All Mine Zones' },
  { id: 'excavation', label: 'Excavation Benches' },
  { id: 'dust', label: 'Dust Hotspots' },
  { id: 'water', label: 'Slime & Check Dams' },
  { id: 'reclamation', label: 'Bio-Reclaimed OB' },
];

const TILE_SIZE = 256;
const MIN_ZOOM = 12;
const MAX_NATIVE_ZOOM = 18;
const MAX_ZOOM = 20;
const DEFAULT_ZOOM = 14;

const SVG_WIDTH = 800;
const SVG_HEIGHT = 490;
const LAT_MIN = 22.147;
const LAT_MAX = 22.164;
const LNG_MIN = 85.5065;
const LNG_MAX = 85.5245;

function projectLatLngToSvg(pos: { lat: number; lng: number }): {
  x: number;
  y: number;
} {
  const x = 100 + ((pos.lng - LNG_MIN) / (LNG_MAX - LNG_MIN)) * 600;
  const y = 420 - ((pos.lat - LAT_MIN) / (LAT_MAX - LAT_MIN)) * 350;
  return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
}

function latLngToWorldPx(
  lat: number,
  lng: number,
  zoom: number
): { x: number; y: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const clampedSin = Math.max(-0.9999, Math.min(0.9999, sinLat));
  const y =
    (0.5 - Math.log((1 + clampedSin) / (1 - clampedSin)) / (4 * Math.PI)) *
    scale;
  return { x, y };
}

function worldPxToLatLng(
  worldX: number,
  worldY: number,
  zoom: number
): { lat: number; lng: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (worldX / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * worldY) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return {
    lat: Math.max(22.05, Math.min(22.26, lat)),
    lng: Math.max(85.4, Math.min(85.62, lng)),
  };
}

function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

function PinBadge({
  pin,
  isSelected,
}: {
  pin: MineZonePin;
  isSelected: boolean;
}) {
  const colorClasses =
    pin.category === 'dust'
      ? 'bg-[#B84A27] border-[#FFFDF9] text-white'
      : pin.category === 'water'
        ? 'bg-[#1E6B52] border-[#FFFDF9] text-white'
        : pin.category === 'reclamation'
          ? 'bg-[#2C5E3B] border-[#FFFDF9] text-white'
          : 'bg-[#14233C] border-[#E8C58E] text-[#FFFDF9]';

  return (
    <div
      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[999px] border-2 text-xs font-bold shadow-md transition-transform ${colorClasses} ${
        isSelected ? 'scale-110 ring-2 ring-[#E8C58E]' : 'hover:scale-105'
      }`}
    >
      {pin.category === 'dust' ? (
        <Wind className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : pin.category === 'water' ? (
        <Droplets className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : pin.category === 'reclamation' ? (
        <Trees className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Mountain className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      )}
      <span className="font-mono whitespace-nowrap">{pin.code}</span>
    </div>
  );
}

interface EsriSatelliteMapProps {
  visiblePins: MineZonePin[];
  selectedPinId: string;
  onSelectPin: (pinId: string) => void;
  activeRouteOrigin: MineZonePin | null;
  activeRouteDest: MineZonePin | null;
  onTileFailure: () => void;
  onSwitchToTopo: () => void;
}

function EsriSatelliteMap({
  visiblePins,
  selectedPinId,
  onSelectPin,
  activeRouteOrigin,
  activeRouteDest,
  onTileFailure,
  onSwitchToTopo,
}: EsriSatelliteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState({ width: 820, height: 490 });
  const [center, setCenter] = useState(NOAMUNDI_MINE_CENTER);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startWorldX: number;
    startWorldY: number;
  } | null>(null);

  const tileStatsRef = useRef<{
    loaded: Set<string>;
    failed: Set<string>;
    triggeredFallback: boolean;
  }>({
    loaded: new Set(),
    failed: new Set(),
    triggeredFallback: false,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
      }
    };
    updateSize();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const handleWheelZoom = useCallback(
    (e: WheelEvent) => {
      e.preventDefault();
      const el = containerRef.current;
      if (!el) return;
      const delta = e.deltaY < 0 ? 1 : -1;
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom + delta));
      if (nextZoom === zoom) return;

      const rect = el.getBoundingClientRect();
      const cursorOffsetX = e.clientX - rect.left - rect.width / 2;
      const cursorOffsetY = e.clientY - rect.top - rect.height / 2;
      const currentCenterWorld = latLngToWorldPx(center.lat, center.lng, zoom);
      const cursorLatLng = worldPxToLatLng(
        currentCenterWorld.x + cursorOffsetX,
        currentCenterWorld.y + cursorOffsetY,
        zoom
      );
      const cursorNewWorld = latLngToWorldPx(
        cursorLatLng.lat,
        cursorLatLng.lng,
        nextZoom
      );
      const nextCenter = worldPxToLatLng(
        cursorNewWorld.x - cursorOffsetX,
        cursorNewWorld.y - cursorOffsetY,
        nextZoom
      );

      setZoom(nextZoom);
      setCenter(nextCenter);
    },
    [center.lat, center.lng, zoom]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.addEventListener('wheel', handleWheelZoom, { passive: false });
    return () => el.removeEventListener('wheel', handleWheelZoom);
  }, [handleWheelZoom]);

  const nativeZoom = Math.min(zoom, MAX_NATIVE_ZOOM);
  const overzoomScale = Math.pow(2, zoom - nativeZoom);

  const centerWorld = latLngToWorldPx(center.lat, center.lng, zoom);
  const topLeftWorldX = centerWorld.x - viewport.width / 2;
  const topLeftWorldY = centerWorld.y - viewport.height / 2;

  const nativeCenterWorld = latLngToWorldPx(center.lat, center.lng, nativeZoom);
  const nativeTopLeftX =
    nativeCenterWorld.x - viewport.width / (2 * overzoomScale);
  const nativeTopLeftY =
    nativeCenterWorld.y - viewport.height / (2 * overzoomScale);

  const tiles = useMemo(() => {
    const numTiles = Math.pow(2, nativeZoom);
    const minTileX = Math.floor(nativeTopLeftX / TILE_SIZE);
    const maxTileX = Math.floor(
      (nativeTopLeftX + viewport.width / overzoomScale) / TILE_SIZE
    );
    const minTileY = Math.floor(nativeTopLeftY / TILE_SIZE);
    const maxTileY = Math.floor(
      (nativeTopLeftY + viewport.height / overzoomScale) / TILE_SIZE
    );

    const list: Array<{
      key: string;
      url: string;
      left: number;
      top: number;
    }> = [];

    for (let ty = minTileY; ty <= maxTileY; ty += 1) {
      if (ty < 0 || ty >= numTiles) continue;
      for (let tx = minTileX; tx <= maxTileX; tx += 1) {
        const wrappedX = ((tx % numTiles) + numTiles) % numTiles;
        const key = `${nativeZoom}/${ty}/${wrappedX}`;
        list.push({
          key: `${key}:${tx}`,
          url: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${nativeZoom}/${ty}/${wrappedX}`,
          left: tx * TILE_SIZE - nativeCenterWorld.x,
          top: ty * TILE_SIZE - nativeCenterWorld.y,
        });
      }
    }
    return list;
  }, [
    nativeCenterWorld.x,
    nativeCenterWorld.y,
    nativeTopLeftX,
    nativeTopLeftY,
    nativeZoom,
    overzoomScale,
    viewport.height,
    viewport.width,
  ]);

  function projectToViewport(pos: { lat: number; lng: number }): {
    x: number;
    y: number;
  } {
    const world = latLngToWorldPx(pos.lat, pos.lng, zoom);
    return {
      x: world.x - topLeftWorldX,
      y: world.y - topLeftWorldY,
    };
  }

  function handleTileLoad(tileKey: string) {
    tileStatsRef.current.loaded.add(tileKey);
    tileStatsRef.current.failed.delete(tileKey);
  }

  function handleTileError(tileKey: string) {
    tileStatsRef.current.failed.add(tileKey);
    if (
      !tileStatsRef.current.triggeredFallback &&
      tileStatsRef.current.loaded.size === 0 &&
      tileStatsRef.current.failed.size >= 4
    ) {
      tileStatsRef.current.triggeredFallback = true;
      onTileFailure();
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const startWorld = latLngToWorldPx(center.lat, center.lng, zoom);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startWorldX: startWorld.x,
      startWorldY: startWorld.y,
    };
    setIsDragging(true);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setCenter(
      worldPxToLatLng(drag.startWorldX - dx, drag.startWorldY - dy, zoom)
    );
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
      setIsDragging(false);
    }
  }

  const routeFromScreen = activeRouteOrigin
    ? projectToViewport(activeRouteOrigin.position)
    : null;
  const routeToScreen = activeRouteDest
    ? projectToViewport(activeRouteDest.position)
    : null;

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      role="region"
      aria-label="Interactive Esri satellite map of Noamundi Iron Ore Mine"
      className={`relative w-full h-full bg-[#14233C] overflow-hidden select-none touch-none ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      {/* Esri World Imagery Tile Grid (native up to Zoom 18, CSS-scaled overzoom for 19–20) */}
      <div className="absolute inset-0 pointer-events-none">
        <div
          style={{
            left: `${viewport.width / 2}px`,
            top: `${viewport.height / 2}px`,
            transform: `scale(${overzoomScale})`,
            transformOrigin: '0 0',
          }}
          className="absolute will-change-transform"
        >
          {tiles.map((tile) => (
            <img
              key={tile.key}
              src={tile.url}
              alt=""
              draggable={false}
              referrerPolicy="no-referrer"
              onLoad={() => handleTileLoad(tile.key)}
              onError={() => handleTileError(tile.key)}
              style={{
                left: `${tile.left}px`,
                top: `${tile.top}px`,
                width: `${TILE_SIZE}px`,
                height: `${TILE_SIZE}px`,
                imageRendering: 'auto',
              }}
              className="absolute max-w-none block"
            />
          ))}
        </div>
        {/* Subtle warm-navy vignette for crisp marker legibility over sunlit red laterite */}
        <div className="absolute inset-0 bg-[#14233C]/15" />
      </div>

      {/* Animated #E8C58E Dispatch Route Polyline Overlay */}
      {routeFromScreen && routeToScreen ? (
        <svg
          width={viewport.width}
          height={viewport.height}
          className="absolute inset-0 pointer-events-none z-10"
        >
          <line
            x1={routeFromScreen.x}
            y1={routeFromScreen.y}
            x2={routeToScreen.x}
            y2={routeToScreen.y}
            stroke="#14233C"
            strokeWidth="7"
            strokeOpacity="0.6"
            strokeLinecap="round"
          />
          <line
            x1={routeFromScreen.x}
            y1={routeFromScreen.y}
            x2={routeToScreen.x}
            y2={routeToScreen.y}
            stroke="#E8C58E"
            strokeWidth="3.5"
            strokeDasharray="9 5"
            strokeLinecap="round"
            className="animate-route-dash"
          />
          <circle
            cx={routeFromScreen.x}
            cy={routeFromScreen.y}
            r="19"
            fill="none"
            stroke="#E8C58E"
            strokeWidth="1.75"
            strokeDasharray="3 3"
          />
          <circle
            cx={routeToScreen.x}
            cy={routeToScreen.y}
            r="22"
            fill="none"
            stroke="#E8C58E"
            strokeWidth="2.25"
          />
        </svg>
      ) : null}

      {/* Exact Lat/Lng Interactive PinBadge Markers */}
      {visiblePins.map((pin) => {
        const pt = projectToViewport(pin.position);
        const isSelected = pin.id === selectedPinId;
        return (
          <button
            key={pin.id}
            type="button"
            onClick={() => onSelectPin(pin.id)}
            aria-label={`${pin.code} ${pin.name}`}
            aria-pressed={isSelected}
            style={{
              left: `${pt.x}px`,
              top: `${pt.y}px`,
            }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E8C58E] rounded-full ${
              isSelected ? 'z-30' : 'z-20'
            }`}
          >
            <PinBadge pin={pin} isSelected={isSelected} />
          </button>
        );
      })}

      {/* Top-Left Live Satellite Status & Layer Switch */}
      <div className="absolute top-3 left-3 z-30 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1.5 bg-[#0D1729]/90 border border-[#2A3F5F] text-[#E8C58E] px-3 py-1.5 rounded-[8px] text-[11px] font-mono">
          <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>
            Esri World Imagery · Zoom {zoom}
            {overzoomScale > 1 ? ` (${overzoomScale}× Digital)` : ''}
          </span>
        </div>
        <button
          type="button"
          onClick={onSwitchToTopo}
          className="inline-flex items-center gap-1.5 bg-[#FFFDF9]/95 hover:bg-[#FAF7F0] border border-[#E5DEC9] text-[#14233C] px-2.5 py-1.5 rounded-[8px] text-[11px] font-semibold cursor-pointer shadow-xs transition-colors"
        >
          <Layers className="w-3.5 h-3.5 text-[#B84A27]" aria-hidden="true" />
          <span>Offline Topo View</span>
        </button>
      </div>

      {/* Top-Right Pan/Zoom Controls */}
      <div className="absolute top-3 right-3 z-30 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + 1))}
          disabled={zoom >= MAX_ZOOM}
          aria-label="Zoom in satellite map"
          className="w-9 h-9 rounded-[9px] bg-[#FFFDF9]/95 hover:bg-[#FAF7F0] border border-[#E5DEC9] text-[#14233C] flex items-center justify-center shadow-sm cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))}
          disabled={zoom <= MIN_ZOOM}
          aria-label="Zoom out satellite map"
          className="w-9 h-9 rounded-[9px] bg-[#FFFDF9]/95 hover:bg-[#FAF7F0] border border-[#E5DEC9] text-[#14233C] flex items-center justify-center shadow-sm cursor-pointer disabled:opacity-50"
        >
          <Minus className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            setCenter(NOAMUNDI_MINE_CENTER);
            setZoom(DEFAULT_ZOOM);
          }}
          aria-label="Recenter on Noamundi Iron Ore Mine"
          title="Recenter on Noamundi (22.1550° N, 85.5150° E)"
          className="w-9 h-9 rounded-[9px] bg-[#FFFDF9]/95 hover:bg-[#FAF7F0] border border-[#E5DEC9] text-[#14233C] flex items-center justify-center shadow-sm cursor-pointer"
        >
          <LocateFixed className="w-4 h-4 text-[#B84A27]" aria-hidden="true" />
        </button>
      </div>

      {/* Standard Esri Attribution */}
      <div className="absolute bottom-0 right-0 z-30 bg-[#0D1729]/85 text-[#E5DEC9] px-2.5 py-1 rounded-tl-[8px] text-[10px] leading-tight pointer-events-none">
        Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community
      </div>
    </div>
  );
}

function OfflineTopographicMap({
  visiblePins,
  selectedPinId,
  onSelectPin,
  activeRouteOrigin,
  activeRouteDest,
  reasonLabel,
  canSwitchToSatellite,
  onSwitchToSatellite,
}: {
  visiblePins: MineZonePin[];
  selectedPinId: string;
  onSelectPin: (pinId: string) => void;
  activeRouteOrigin: MineZonePin | null;
  activeRouteDest: MineZonePin | null;
  reasonLabel: string;
  canSwitchToSatellite: boolean;
  onSwitchToSatellite: () => void;
}) {
  const routeFromPt = activeRouteOrigin
    ? projectLatLngToSvg(activeRouteOrigin.position)
    : null;
  const routeToPt = activeRouteDest
    ? projectLatLngToSvg(activeRouteDest.position)
    : null;

  const crusherPt = projectLatLngToSvg(NOAMUNDI_MAP_PINS[3].position); // CR-01
  const sectorBPt = projectLatLngToSvg(NOAMUNDI_MAP_PINS[2].position); // HR-SB
  const hill1Pt = projectLatLngToSvg(NOAMUNDI_MAP_PINS[0].position); // H1-B3
  const hill2Pt = projectLatLngToSvg(NOAMUNDI_MAP_PINS[1].position); // H2-B4
  const slimePt = projectLatLngToSvg(NOAMUNDI_MAP_PINS[4].position); // SP-01
  const checkDamPt = projectLatLngToSvg(NOAMUNDI_MAP_PINS[5].position); // CD-03
  const obNorthPt = projectLatLngToSvg(NOAMUNDI_MAP_PINS[6].position); // OB-N1

  return (
    <div className="relative w-full h-full bg-[#14233C] select-none overflow-hidden">
      <svg
        viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label="Noamundi Iron Ore Mine calibrated offline topographic sector map"
        className="w-full h-full block"
      >
        <defs>
          <radialGradient id="hill-warm-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#9A462B" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#14233C" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width={SVG_WIDTH} height={SVG_HEIGHT} fill="#14233C" />

        {/* Topographic terrain glows */}
        <ellipse cx={hill1Pt.x} cy={hill1Pt.y} rx="145" ry="95" fill="url(#hill-warm-glow)" />
        <ellipse cx={hill2Pt.x} cy={hill2Pt.y} rx="140" ry="88" fill="url(#hill-warm-glow)" />

        {/* Coordinate Graticule Grid */}
        <g stroke="#24385B" strokeWidth="1" opacity="0.75">
          {[110, 210, 310, 410].map((gy) => (
            <line key={`lat-${gy}`} x1="0" y1={gy} x2={SVG_WIDTH} y2={gy} />
          ))}
          {[160, 320, 480, 640].map((gx) => (
            <line key={`lng-${gx}`} x1={gx} y1="0" x2={gx} y2={SVG_HEIGHT} />
          ))}
        </g>

        {/* Elevation Contours (Hill 1, Hill 2 & North OB Dump) */}
        <g fill="none" stroke="#E8C58E" opacity="0.22">
          <ellipse cx={hill1Pt.x + 12} cy={hill1Pt.y} rx="64" ry="42" strokeWidth="1.1" />
          <ellipse cx={hill1Pt.x + 12} cy={hill1Pt.y} rx="108" ry="68" strokeWidth="0.85" />
          <ellipse cx={hill1Pt.x + 12} cy={hill1Pt.y} rx="154" ry="96" strokeWidth="0.7" />

          <ellipse cx={hill2Pt.x - 10} cy={hill2Pt.y} rx="58" ry="38" strokeWidth="1.1" />
          <ellipse cx={hill2Pt.x - 10} cy={hill2Pt.y} rx="98" ry="64" strokeWidth="0.85" />

          <path
            d={`M ${obNorthPt.x - 95} ${obNorthPt.y + 45} Q ${obNorthPt.x} ${obNorthPt.y - 45} ${obNorthPt.x + 105} ${obNorthPt.y + 38}`}
            strokeWidth="1.2"
          />
          <path
            d={`M ${obNorthPt.x - 120} ${obNorthPt.y + 72} Q ${obNorthPt.x} ${obNorthPt.y - 18} ${obNorthPt.x + 125} ${obNorthPt.y + 62}`}
            strokeWidth="0.9"
          />
        </g>

        {/* Slime Pond #1 Basin & East Garland Drain Channel */}
        <ellipse
          cx={slimePt.x}
          cy={slimePt.y}
          rx="54"
          ry="34"
          fill="#1E6B52"
          fillOpacity="0.34"
          stroke="#4ADE80"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeDasharray="4 3"
        />
        <path
          d={`M ${obNorthPt.x + 16} ${obNorthPt.y + 20} Q ${checkDamPt.x + 30} ${(obNorthPt.y + checkDamPt.y) / 2} ${checkDamPt.x} ${checkDamPt.y}`}
          fill="none"
          stroke="#2E7D6B"
          strokeWidth="2.5"
          strokeDasharray="6 4"
          opacity="0.7"
        />

        {/* Mine Haul-Road Contours */}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path
            d={`M ${crusherPt.x} ${crusherPt.y} L ${sectorBPt.x} ${sectorBPt.y} L ${hill1Pt.x} ${hill1Pt.y} L ${obNorthPt.x} ${obNorthPt.y}`}
            stroke="#5C5446"
            strokeWidth="7"
            opacity="0.55"
          />
          <path
            d={`M ${crusherPt.x} ${crusherPt.y} L ${sectorBPt.x} ${sectorBPt.y} L ${hill1Pt.x} ${hill1Pt.y} L ${obNorthPt.x} ${obNorthPt.y}`}
            stroke="#E6C79C"
            strokeWidth="1.4"
            strokeDasharray="5 5"
            opacity="0.48"
          />
          <path
            d={`M ${sectorBPt.x} ${sectorBPt.y} L ${hill2Pt.x} ${hill2Pt.y} L ${checkDamPt.x} ${checkDamPt.y}`}
            stroke="#5C5446"
            strokeWidth="6"
            opacity="0.5"
          />
          <path
            d={`M ${sectorBPt.x} ${sectorBPt.y} L ${hill2Pt.x} ${hill2Pt.y} L ${checkDamPt.x} ${checkDamPt.y}`}
            stroke="#E6C79C"
            strokeWidth="1.2"
            strokeDasharray="5 5"
            opacity="0.42"
          />
          <path
            d={`M ${sectorBPt.x} ${sectorBPt.y} L ${slimePt.x} ${slimePt.y}`}
            stroke="#5C5446"
            strokeWidth="5.5"
            opacity="0.5"
          />
          <path
            d={`M ${sectorBPt.x} ${sectorBPt.y} L ${slimePt.x} ${slimePt.y}`}
            stroke="#E6C79C"
            strokeWidth="1.2"
            strokeDasharray="5 5"
            opacity="0.4"
          />
        </g>

        {/* Sector Labels */}
        <g
          fontFamily="IBM Plex Mono, monospace"
          fontSize="10"
          fontWeight="600"
          fill="#D6CFC2"
          opacity="0.72"
        >
          <text x={crusherPt.x} y={crusherPt.y - 26} textAnchor="middle">
            CRUSHER &amp; HYDRANT BAY
          </text>
          <text x={sectorBPt.x} y={sectorBPt.y + 30} textAnchor="middle" fill="#FDBA74">
            SECTOR B HAUL CORRIDOR
          </text>
          <text x={hill1Pt.x} y={hill1Pt.y - 26} textAnchor="middle">
            HILL 1 BENCH 3
          </text>
          <text x={hill2Pt.x} y={hill2Pt.y + 30} textAnchor="middle">
            HILL 2 BENCH 4
          </text>
          <text x={slimePt.x} y={slimePt.y + 32} textAnchor="middle" fill="#86EFAC">
            SLIME POND #1 BASIN
          </text>
          <text x={checkDamPt.x} y={checkDamPt.y + 28} textAnchor="middle" fill="#86EFAC">
            EAST GARLAND CHECK DAM
          </text>
          <text x={obNorthPt.x} y={obNorthPt.y - 24} textAnchor="middle" fill="#A7F3D0">
            NORTH OB BIO-RECLAIMED
          </text>
        </g>

        {/* Animated Dashed #E8C58E Haul-Corridor Route Line */}
        {routeFromPt && routeToPt ? (
          <g>
            <line
              x1={routeFromPt.x}
              y1={routeFromPt.y}
              x2={routeToPt.x}
              y2={routeToPt.y}
              stroke="#E8C58E"
              strokeWidth="7"
              strokeOpacity="0.22"
              strokeLinecap="round"
            />
            <line
              x1={routeFromPt.x}
              y1={routeFromPt.y}
              x2={routeToPt.x}
              y2={routeToPt.y}
              stroke="#E8C58E"
              strokeWidth="3.5"
              strokeDasharray="9 5"
              strokeLinecap="round"
              className="animate-route-dash"
            />
            <circle
              cx={routeFromPt.x}
              cy={routeFromPt.y}
              r="18"
              fill="none"
              stroke="#E8C58E"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            <circle
              cx={routeToPt.x}
              cy={routeToPt.y}
              r="21"
              fill="none"
              stroke="#E8C58E"
              strokeWidth="2"
            />
          </g>
        ) : null}
      </svg>

      {/* Clickable PinBadge Markers aligned to Normalized Lat/Lng */}
      {visiblePins.map((pin) => {
        const pt = projectLatLngToSvg(pin.position);
        const isSelected = pin.id === selectedPinId;
        return (
          <button
            key={pin.id}
            type="button"
            onClick={() => onSelectPin(pin.id)}
            aria-label={`${pin.code} ${pin.name}`}
            aria-pressed={isSelected}
            style={{
              left: `${(pt.x / SVG_WIDTH) * 100}%`,
              top: `${(pt.y / SVG_HEIGHT) * 100}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-10 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E8C58E] rounded-full"
          >
            <PinBadge pin={pin} isSelected={isSelected} />
          </button>
        );
      })}

      {/* Cartographic Mode Stamp & Optional Return to Satellite */}
      <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2">
        <div className="bg-[#0D1729]/90 border border-[#2A3F5F] text-[#E8C58E] px-3 py-1.5 rounded-[8px] text-[11px] font-mono pointer-events-none">
          {reasonLabel}
        </div>
        {canSwitchToSatellite ? (
          <button
            type="button"
            onClick={onSwitchToSatellite}
            className="inline-flex items-center gap-1.5 bg-[#FFFDF9]/95 hover:bg-[#FAF7F0] border border-[#E5DEC9] text-[#14233C] px-2.5 py-1.5 rounded-[8px] text-[11px] font-semibold cursor-pointer shadow-xs transition-colors"
          >
            <Globe className="w-3.5 h-3.5 text-[#1E6B52]" aria-hidden="true" />
            <span>Esri Satellite View</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function NoamundiMapTab({
  mode,
  targetPinId,
  onRouteDispatched,
}: NoamundiMapTabProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | MineZoneCategory>(
    'all'
  );
  const [selectedPinId, setSelectedPinId] = useState<string>('pin-sector-b-dust');
  const [originPinId, setOriginPinId] = useState<string>('pin-crusher-station');
  const [destPinId, setDestPinId] = useState<string>('pin-sector-b-dust');
  const [vehicleRole, setVehicleRole] = useState<
    'Water Tanker #04' | 'Safety Supervisor'
  >('Water Tanker #04');
  const [routeResult, setRouteResult] = useState<RouteResultInfo | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);

  const [browserOnline, setBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [tileLoadFailed, setTileLoadFailed] = useState(false);
  const [manualLayer, setManualLayer] = useState<'auto' | 'satellite' | 'topo'>(
    'auto'
  );
  const [activeRoute, setActiveRoute] = useState<{
    originId: string;
    destId: string;
  } | null>(null);

  useEffect(() => {
    const handleOnline = () => {
      setBrowserOnline(true);
      setTileLoadFailed(false);
    };
    const handleOffline = () => setBrowserOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!targetPinId) return;
    const match = NOAMUNDI_MAP_PINS.find((p) => p.id === targetPinId);
    if (!match) return;
    setCategoryFilter('all');
    setSelectedPinId(match.id);
    setDestPinId(match.id);
    setOriginPinId((prevOrigin) => {
      if (prevOrigin !== match.id) return prevOrigin;
      return match.id === 'pin-crusher-station'
        ? 'pin-slime-pond'
        : 'pin-crusher-station';
    });
  }, [targetPinId]);

  const isOnlineCapable = (mode === 'live' || browserOnline) && !tileLoadFailed;
  const showEsriSatellite =
    manualLayer === 'topo' ? false : isOnlineCapable;

  const visiblePins = useMemo(() => {
    const filtered =
      categoryFilter === 'all'
        ? NOAMUNDI_MAP_PINS
        : NOAMUNDI_MAP_PINS.filter((p) => p.category === categoryFilter);
    return [...filtered].sort((a, b) => b.position.lat - a.position.lat);
  }, [categoryFilter]);

  const selectedPin =
    NOAMUNDI_MAP_PINS.find((p) => p.id === selectedPinId) ?? NOAMUNDI_MAP_PINS[0];
  const originPin =
    NOAMUNDI_MAP_PINS.find((p) => p.id === originPinId) ?? NOAMUNDI_MAP_PINS[0];
  const destPin =
    NOAMUNDI_MAP_PINS.find((p) => p.id === destPinId) ?? NOAMUNDI_MAP_PINS[2];

  const activeRouteOrigin = activeRoute
    ? NOAMUNDI_MAP_PINS.find((p) => p.id === activeRoute.originId) ?? null
    : null;
  const activeRouteDest = activeRoute
    ? NOAMUNDI_MAP_PINS.find((p) => p.id === activeRoute.destId) ?? null
    : null;

  function handleSelectPin(pinId: string) {
    setSelectedPinId(pinId);
    if (pinId !== originPinId) {
      setDestPinId(pinId);
    }
  }

  function handleComputeRoute() {
    if (originPin.id === destPin.id) {
      setRouteError('Origin and destination zones must be different.');
      return;
    }
    setRouteError(null);

    const distM = haversineMeters(originPin.position, destPin.position);
    const distKm = (distM / 1000).toFixed(2);
    const estMinutes = Math.max(2, Math.round((distM / 1000 / 18) * 60));

    const info: RouteResultInfo = {
      distanceLabel: `${distKm} km`,
      durationLabel: `${estMinutes} min`,
      modeNote: showEsriSatellite
        ? 'Esri satellite mine haul corridor (18 km/h avg speed)'
        : 'Offline topographic haul corridor (18 km/h avg mine speed)',
    };

    setActiveRoute({ originId: originPin.id, destId: destPin.id });
    setRouteResult(info);
    onRouteDispatched({
      id: `RTE-${Date.now().toString().slice(-4)}`,
      vehicleRole,
      fromName: originPin.code,
      toName: destPin.code,
      distanceText: `${info.distanceLabel} · ${info.durationLabel}`,
      dispatchedAt:
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }) + ' IST',
    });
  }

  const topoReasonLabel = tileLoadFailed
    ? 'Offline Topographic Fallback · Satellite Tiles Unavailable'
    : !browserOnline
      ? 'Offline Topographic Sector Map · Haversine Haul Routing'
      : 'Calibrated Topographic Sector Map · Haversine Haul Routing';

  return (
    <section aria-labelledby="noamundi-map-heading" className="space-y-4">
      {/* Cartography Header & Zone Filter Chips */}
      <div className="bg-[#FFFDF9] border border-[#E5DEC9] rounded-[16px] px-5 py-4 shadow-[0_2px_10px_rgba(20,35,60,0.04)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-[9px] bg-[#F6EDE0] border border-[#E5DEC9] text-[#B84A27] flex items-center justify-center shrink-0 mt-0.5">
            <Compass className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="noamundi-map-heading"
              className="font-serif text-xl font-bold text-[#14233C]"
            >
              Noamundi Sector Cartography &amp; Fleet Dispatch
            </h2>
            <p className="text-xs text-[#6E6556] mt-0.5">
              Lease Center 22.1550° N, 85.5150° E · West Singhbhum, Jharkhand · Tap any pin for live telemetry
            </p>
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter mine map zones"
          className="flex flex-wrap items-center gap-1.5"
        >
          {CATEGORY_FILTERS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              aria-pressed={categoryFilter === cat.id}
              className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-[999px] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === cat.id
                  ? 'bg-[#B84A27] text-white border-[#B84A27]'
                  : 'bg-[#FAF7F0] text-[#4E473B] border-[#E5DEC9] hover:text-[#14233C]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Map Frame */}
        <div className="lg:col-span-8 bg-[#FFFDF9] border border-[#E5DEC9] rounded-[16px] overflow-hidden shadow-[0_2px_10px_rgba(20,35,60,0.04)]">
          <div className="relative w-full h-[400px] lg:h-[490px] bg-[#14233C]">
            {showEsriSatellite ? (
              <EsriSatelliteMap
                visiblePins={visiblePins}
                selectedPinId={selectedPin.id}
                onSelectPin={handleSelectPin}
                activeRouteOrigin={activeRouteOrigin}
                activeRouteDest={activeRouteDest}
                onTileFailure={() => setTileLoadFailed(true)}
                onSwitchToTopo={() => setManualLayer('topo')}
              />
            ) : (
              <OfflineTopographicMap
                visiblePins={visiblePins}
                selectedPinId={selectedPin.id}
                onSelectPin={handleSelectPin}
                activeRouteOrigin={activeRouteOrigin}
                activeRouteDest={activeRouteDest}
                reasonLabel={topoReasonLabel}
                canSwitchToSatellite={browserOnline}
                onSwitchToSatellite={() => {
                  setTileLoadFailed(false);
                  setManualLayer('satellite');
                }}
              />
            )}
          </div>

          {/* Warm Quick Jump Strip */}
          <div className="p-3.5 bg-[#F6F1E7] border-t border-[#E5DEC9] flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#6E6556] whitespace-nowrap shrink-0 px-1">
              Quick Jump:
            </span>
            {visiblePins.map((pin) => (
              <button
                key={pin.id}
                type="button"
                onClick={() => handleSelectPin(pin.id)}
                className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-[8px] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  pin.id === selectedPin.id
                    ? 'bg-[#14233C] text-[#FFFDF9] border-[#14233C]'
                    : 'bg-[#FFFDF9] text-[#14233C] border-[#E5DEC9] hover:border-[#B84A27]'
                }`}
              >
                <span className="font-mono">{pin.code}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Right Side Card: Live Zone Sensor Metrics & Fleet Dispatch Routing */}
        <aside className="lg:col-span-4 bg-[#FFFDF9] border border-[#E5DEC9] rounded-[16px] p-4 space-y-3.5 shadow-[0_2px_10px_rgba(20,35,60,0.04)]">
          <div className="pb-3 border-b border-[#EFE8D8]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-mono font-semibold text-[#9C4221]">
                {selectedPin.code} · {selectedPin.categoryLabel}
              </span>
              <span
                className={`font-semibold ${
                  selectedPin.status === 'Nominal'
                    ? 'text-[#1E6B52]'
                    : selectedPin.status === 'Action Dispatched'
                      ? 'text-[#B84A27]'
                      : 'text-[#B45309]'
                }`}
              >
                {selectedPin.status}
              </span>
            </div>
            <h3 className="font-serif text-lg font-bold text-[#14233C] mt-0.5">
              {selectedPin.name}
            </h3>
            <p className="text-xs text-[#5C5446] mt-1 leading-snug">
              {selectedPin.notes}
            </p>
          </div>

          {/* Sensor Telemetry Readouts */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold text-[#6E6556]">
              Live Zone Sensor Metrics
            </h4>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-2.5 rounded-[10px] bg-[#F6F1E7] border border-[#E5DEC9]">
                <div className="flex items-center gap-1.5 text-xs text-[#5C5446]">
                  <Gauge className="w-3.5 h-3.5 text-[#B84A27]" aria-hidden="true" />
                  <span>Dust PM10</span>
                </div>
                <p
                  className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                    selectedPin.dustPm10 > 100
                      ? 'text-[#B91C1C]'
                      : 'text-[#14233C]'
                  }`}
                >
                  {selectedPin.dustPm10} µg/m³
                </p>
              </div>

              <div className="p-2.5 rounded-[10px] bg-[#F6F1E7] border border-[#E5DEC9]">
                <div className="flex items-center gap-1.5 text-xs text-[#5C5446]">
                  <Droplets className="w-3.5 h-3.5 text-[#1E6B52]" aria-hidden="true" />
                  <span>Water Freeboard</span>
                </div>
                <p className="text-base font-bold font-mono tabular-nums text-[#14233C] mt-0.5">
                  {selectedPin.waterFreeboardM !== null
                    ? `${selectedPin.waterFreeboardM.toFixed(1)} m`
                    : 'Dry Sector'}
                </p>
              </div>
            </div>

            <div className="px-3 py-2.5 rounded-[10px] bg-[#FAF7F0] border border-[#E5DEC9] space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5C5446]">Slope Stability</span>
                <span className="font-semibold text-[#14233C]">
                  {selectedPin.slopeStability}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#EFE8D8]">
                <span className="text-[#5C5446]">Unit Status</span>
                <span className="font-semibold text-[#9C4221]">
                  {selectedPin.sprinklerStatus}
                </span>
              </div>
            </div>
          </div>

          {/* Fleet Routing Control */}
          <div className="pt-3 border-t border-[#EFE8D8] space-y-2.5">
            <h4 className="font-serif text-base font-bold text-[#14233C] flex items-center gap-2">
              <RouteIcon className="w-4 h-4 text-[#B84A27]" aria-hidden="true" />
              <span>Fleet &amp; Tanker Dispatch Routing</span>
            </h4>

            <div
              role="group"
              aria-label="Select dispatch unit"
              className="grid grid-cols-2 gap-1.5 p-1 bg-[#F4EFE4] border border-[#E5DEC9] rounded-[10px]"
            >
              <button
                type="button"
                onClick={() => setVehicleRole('Water Tanker #04')}
                aria-pressed={vehicleRole === 'Water Tanker #04'}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] text-xs font-semibold rounded-[8px] transition-colors whitespace-nowrap cursor-pointer ${
                  vehicleRole === 'Water Tanker #04'
                    ? 'bg-[#FFFDF9] text-[#14233C] shadow-xs border border-[#DFD6C2]'
                    : 'text-[#5C5446] hover:text-[#14233C]'
                }`}
              >
                <Truck className="w-3.5 h-3.5 text-[#B84A27]" aria-hidden="true" />
                <span>Water Tanker</span>
              </button>
              <button
                type="button"
                onClick={() => setVehicleRole('Safety Supervisor')}
                aria-pressed={vehicleRole === 'Safety Supervisor'}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] text-xs font-semibold rounded-[8px] transition-colors whitespace-nowrap cursor-pointer ${
                  vehicleRole === 'Safety Supervisor'
                    ? 'bg-[#FFFDF9] text-[#14233C] shadow-xs border border-[#DFD6C2]'
                    : 'text-[#5C5446] hover:text-[#14233C]'
                }`}
              >
                <Navigation className="w-3.5 h-3.5 text-[#B84A27]" aria-hidden="true" />
                <span>Supervisor</span>
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <label
                  htmlFor="route-origin-select"
                  className="block font-semibold text-[#353028] mb-0.5"
                >
                  Origin Zone
                </label>
                <select
                  id="route-origin-select"
                  value={originPinId}
                  onChange={(e) => setOriginPinId(e.target.value)}
                  className="w-full px-3 py-1.5 min-h-[36px] rounded-[9px] border border-[#E5DEC9] bg-[#FAF7F0] text-[#14233C] font-medium"
                >
                  {NOAMUNDI_MAP_PINS.map((pin) => (
                    <option key={pin.id} value={pin.id}>
                      {pin.code} — {pin.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="route-dest-select"
                  className="block font-semibold text-[#353028] mb-0.5"
                >
                  Destination Zone
                </label>
                <select
                  id="route-dest-select"
                  value={destPinId}
                  onChange={(e) => setDestPinId(e.target.value)}
                  className="w-full px-3 py-1.5 min-h-[36px] rounded-[9px] border border-[#E5DEC9] bg-[#FAF7F0] text-[#14233C] font-medium"
                >
                  {NOAMUNDI_MAP_PINS.map((pin) => (
                    <option key={pin.id} value={pin.id}>
                      {pin.code} — {pin.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={handleComputeRoute}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-[10px] bg-[#B84A27] hover:bg-[#9C3D1E] text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs"
            >
              <Navigation className="w-4 h-4" aria-hidden="true" />
              <span>Route {vehicleRole} Between Pins</span>
            </button>

            {routeError ? (
              <div
                role="alert"
                className="p-3 rounded-[9px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]"
              >
                {routeError}
              </div>
            ) : null}

            {routeResult ? (
              <div className="p-3.5 rounded-[10px] bg-[#F6F1E7] border border-[#DFD6C2] text-xs space-y-1">
                <div className="flex items-center justify-between font-bold text-[#14233C]">
                  <span>{vehicleRole} Route Active</span>
                  <span className="font-mono tabular-nums text-[#9C4221]">
                    {routeResult.distanceLabel} · {routeResult.durationLabel}
                  </span>
                </div>
                <p className="text-[#5C5446]">{routeResult.modeNote}</p>
              </div>
            ) : null}
          </div>
        </aside>
      </div>
    </section>
  );
}
