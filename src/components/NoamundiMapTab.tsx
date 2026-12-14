import { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  Droplets,
  Gauge,
  Mountain,
  Navigation,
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

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

const CATEGORY_FILTERS: Array<{ id: 'all' | MineZoneCategory; label: string }> = [
  { id: 'all', label: 'All Mine Zones' },
  { id: 'excavation', label: 'Excavation Benches' },
  { id: 'dust', label: 'Dust Hotspots' },
  { id: 'water', label: 'Slime & Check Dams' },
  { id: 'reclamation', label: 'Bio-Reclaimed OB' },
];

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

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

function formatDurationMinutes(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  return `${mins} min`;
}

interface MineRouteOverlayProps {
  originLat: number | null;
  originLng: number | null;
  destLat: number | null;
  destLng: number | null;
  dispatchNonce: number;
  onResult: (info: RouteResultInfo | null, error: string | null) => void;
  onLoadingChange: (loading: boolean) => void;
}

function MineRouteOverlay({
  originLat,
  originLng,
  destLat,
  destLng,
  dispatchNonce,
  onResult,
  onLoadingChange,
}: MineRouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);
  const onResultRef = useRef(onResult);
  const onLoadingRef = useRef(onLoadingChange);

  useEffect(() => {
    onResultRef.current = onResult;
    onLoadingRef.current = onLoadingChange;
  });

  useEffect(() => {
    if (
      dispatchNonce === 0 ||
      originLat == null ||
      originLng == null ||
      destLat == null ||
      destLng == null
    ) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      return;
    }

    if (!routesLib || !mapsLib || !coreLib || !map) {
      return;
    }

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}#${dispatchNonce}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onLoadingRef.current(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);

        if (routes && routes.length > 0) {
          const primaryRoute = routes[0];
          const newPolylines = primaryRoute.createPolylines();
          newPolylines.forEach((polyline: google.maps.Polyline) => {
            polyline.setOptions({
              strokeColor: '#E8C58E',
              strokeOpacity: 0.98,
              strokeWeight: 5,
            });
            polyline.setMap(map);
          });
          polylinesRef.current = newPolylines;

          if (primaryRoute.viewport) {
            map.fitBounds(primaryRoute.viewport);
          }

          const distM =
            primaryRoute.distanceMeters ??
            haversineMeters(
              { lat: originLat, lng: originLng },
              { lat: destLat, lng: destLng }
            );
          const durSec = Math.round((primaryRoute.durationMillis ?? 120000) / 1000);
          onResultRef.current(
            {
              distanceLabel: `${(distM / 1000).toFixed(2)} km`,
              durationLabel: formatDurationMinutes(durSec),
              modeNote: 'Computed via Google Maps Routes API',
            },
            null
          );
          return;
        }

        const line = new mapsLib.Polyline({
          path: [
            { lat: originLat, lng: originLng },
            { lat: destLat, lng: destLng },
          ],
          strokeColor: '#E8C58E',
          strokeOpacity: 0.95,
          strokeWeight: 4,
          geodesic: true,
        });
        line.setMap(map);
        polylinesRef.current = [line];

        const bounds = new coreLib.LatLngBounds();
        bounds.extend({ lat: originLat, lng: originLng });
        bounds.extend({ lat: destLat, lng: destLng });
        map.fitBounds(bounds);

        const distM = haversineMeters(
          { lat: originLat, lng: originLng },
          { lat: destLat, lng: destLng }
        );
        const estMinutes = Math.max(2, Math.round((distM / 1000 / 18) * 60));
        onResultRef.current(
          {
            distanceLabel: `${(distM / 1000).toFixed(2)} km`,
            durationLabel: `${estMinutes} min`,
            modeNote: 'Internal mine haul corridor (off-road bench link)',
          },
          null
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);

        const errMsg = err instanceof Error ? err.message : String(err);
        if (
          errMsg.includes('RESOURCE_EXHAUSTED') ||
          errMsg.includes('OVER_QUERY_LIMIT') ||
          errMsg.includes('429')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }

        const distM = haversineMeters(
          { lat: originLat, lng: originLng },
          { lat: destLat, lng: destLng }
        );
        if (mapsLib && coreLib) {
          const line = new mapsLib.Polyline({
            path: [
              { lat: originLat, lng: originLng },
              { lat: destLat, lng: destLng },
            ],
            strokeColor: '#E8C58E',
            strokeOpacity: 0.95,
            strokeWeight: 4,
            geodesic: true,
          });
          line.setMap(map);
          polylinesRef.current = [line];
          const bounds = new coreLib.LatLngBounds();
          bounds.extend({ lat: originLat, lng: originLng });
          bounds.extend({ lat: destLat, lng: destLng });
          map.fitBounds(bounds);
        }
        const estMinutes = Math.max(2, Math.round((distM / 1000 / 18) * 60));
        onResultRef.current(
          {
            distanceLabel: `${(distM / 1000).toFixed(2)} km`,
            durationLabel: `${estMinutes} min`,
            modeNote: 'Internal haul corridor fallback (Routes API off-road)',
          },
          null
        );
      });

    return () => {
      cancelled = true;
    };
  }, [
    routesLib,
    mapsLib,
    coreLib,
    map,
    originLat,
    originLng,
    destLat,
    destLng,
    dispatchNonce,
  ]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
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

function MapFailureListener({ onFailure }: { onFailure: () => void }) {
  const status = useApiLoadingStatus();
  useEffect(() => {
    if (
      status === APILoadingStatus.FAILED ||
      status === APILoadingStatus.AUTH_FAILURE
    ) {
      onFailure();
    }
  }, [status, onFailure]);
  return null;
}

function OfflineTopographicMap({
  visiblePins,
  selectedPinId,
  onSelectPin,
  activeRouteOrigin,
  activeRouteDest,
  reasonLabel,
}: {
  visiblePins: MineZonePin[];
  selectedPinId: string;
  onSelectPin: (pinId: string) => void;
  activeRouteOrigin: MineZonePin | null;
  activeRouteDest: MineZonePin | null;
  reasonLabel: string;
}) {
  const routeFromPt = activeRouteOrigin
    ? projectLatLngToSvg(activeRouteOrigin.position)
    : null;
  const routeToPt = activeRouteDest
    ? projectLatLngToSvg(activeRouteDest.position)
    : null;

  // Compute haul-road segments connecting mine zones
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
        aria-label="Noamundi Iron Ore Mine interactive topographic sector map"
        className="w-full h-full block"
      >
        <defs>
          <radialGradient id="hill-warm-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#9A462B" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#14233C" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width={SVG_WIDTH} height={SVG_HEIGHT} fill="#14233C" />

        {/* Subtle topographic terrain glows */}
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

      {/* Cartographic Mode Corner Stamp */}
      <div className="absolute top-3 left-3 z-10 bg-[#0D1729]/85 border border-[#2A3F5F] text-[#E8C58E] px-3 py-1.5 rounded-[8px] text-[11px] font-mono pointer-events-none">
        {reasonLabel}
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
  const [dispatchNonce, setDispatchNonce] = useState(0);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeResult, setRouteResult] = useState<RouteResultInfo | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [mapsFailed, setMapsFailed] = useState(false);
  const [svgActiveRoute, setSvgActiveRoute] = useState<{
    originId: string;
    destId: string;
  } | null>(null);

  useEffect(() => {
    const handleQuota = () => setMapsFailed(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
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

  const useSvgCartography = mode === 'offline' || !MAPS_API_KEY || mapsFailed;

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

  const svgOriginPin = svgActiveRoute
    ? NOAMUNDI_MAP_PINS.find((p) => p.id === svgActiveRoute.originId) ?? null
    : null;
  const svgDestPin = svgActiveRoute
    ? NOAMUNDI_MAP_PINS.find((p) => p.id === svgActiveRoute.destId) ?? null
    : null;

  function handleSelectPin(pinId: string) {
    setSelectedPinId(pinId);
    if (pinId !== originPinId) {
      setDestPinId(pinId);
    }
  }

  function handleRouteCallback(
    info: RouteResultInfo | null,
    err: string | null
  ) {
    setRouteResult(info);
    setRouteError(err);
    if (info) {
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
  }

  function handleComputeRoute() {
    if (originPin.id === destPin.id) {
      setRouteError('Origin and destination zones must be different.');
      return;
    }
    setRouteError(null);

    if (useSvgCartography) {
      const distM = haversineMeters(originPin.position, destPin.position);
      const distKm = (distM / 1000).toFixed(2);
      const estMinutes = Math.max(2, Math.round((distM / 1000 / 18) * 60));
      setSvgActiveRoute({ originId: originPin.id, destId: destPin.id });
      handleRouteCallback(
        {
          distanceLabel: `${distKm} km`,
          durationLabel: `${estMinutes} min`,
          modeNote: 'Offline topographic haul corridor (18 km/h avg mine speed)',
        },
        null
      );
      return;
    }

    setDispatchNonce((n) => n + 1);
  }

  const svgReasonLabel =
    mode === 'offline'
      ? 'Offline Topographic Sector Map · Haversine Haul Routing'
      : mapsFailed
        ? 'Topographic Fallback Map · Live Maps Unavailable'
        : 'Topographic Sector Map · Offline-Ready Cartography';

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
            {useSvgCartography ? (
              <OfflineTopographicMap
                visiblePins={visiblePins}
                selectedPinId={selectedPin.id}
                onSelectPin={handleSelectPin}
                activeRouteOrigin={svgOriginPin}
                activeRouteDest={svgDestPin}
                reasonLabel={svgReasonLabel}
              />
            ) : (
              <APIProvider
                apiKey={MAPS_API_KEY!}
                libraries={['marker', 'routes']}
                language="en"
                region="IN"
              >
                <MapFailureListener onFailure={() => setMapsFailed(true)} />
                <GoogleMap
                  defaultCenter={NOAMUNDI_MINE_CENTER}
                  defaultZoom={14}
                  mapTypeId="hybrid"
                  mapId="DEMO_MAP_ID"
                  gestureHandling="greedy"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  className="w-full h-full"
                >
                  {visiblePins.map((pin, idx) => {
                    const isSelected = pin.id === selectedPin.id;
                    return (
                      <AdvancedMarker
                        key={pin.id}
                        position={pin.position}
                        title={pin.name}
                        zIndex={isSelected ? 1000 : idx + 1}
                        onClick={() => handleSelectPin(pin.id)}
                      >
                        <PinBadge pin={pin} isSelected={isSelected} />
                      </AdvancedMarker>
                    );
                  })}

                  <MineRouteOverlay
                    originLat={dispatchNonce > 0 ? originPin.position.lat : null}
                    originLng={dispatchNonce > 0 ? originPin.position.lng : null}
                    destLat={dispatchNonce > 0 ? destPin.position.lat : null}
                    destLng={dispatchNonce > 0 ? destPin.position.lng : null}
                    dispatchNonce={dispatchNonce}
                    onResult={handleRouteCallback}
                    onLoadingChange={setRouteLoading}
                  />
                </GoogleMap>
              </APIProvider>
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
              disabled={routeLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-[10px] bg-[#B84A27] hover:bg-[#9C3D1E] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
            >
              <Navigation className="w-4 h-4" aria-hidden="true" />
              <span>
                {routeLoading
                  ? 'Computing Route...'
                  : `Route ${vehicleRole} Between Pins`}
              </span>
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
