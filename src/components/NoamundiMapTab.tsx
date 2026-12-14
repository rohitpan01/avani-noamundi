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
  MapPin,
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

interface RouteResultInfo {
  distanceLabel: string;
  durationLabel: string;
  modeNote: string;
}

interface NoamundiMapTabProps {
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
          onResultRef.current(
            null,
            'Google Maps routing quota reached. Review the notice at the top of the page.'
          );
          return;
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

function MapStatusOverlay() {
  const status = useApiLoadingStatus();
  if (
    status === APILoadingStatus.FAILED ||
    status === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="absolute inset-0 bg-[#14233C]/90 flex items-center justify-center p-6 text-center z-10">
        <div className="max-w-md bg-[#FFFDF9] border border-[#E5DEC9] rounded-[14px] p-5">
          <p className="font-serif text-base font-bold text-[#14233C]">
            Unable to load Google Maps tiles
          </p>
          <p className="text-xs text-[#5C5446] mt-1">
            Verify the Google Maps Platform API key or quota status, then reload. Zone sensor metrics remain selectable in the dispatch panel.
          </p>
        </div>
      </div>
    );
  }
  return null;
}

export function NoamundiMapTab({ onRouteDispatched }: NoamundiMapTabProps) {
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
    setDispatchNonce((n) => n + 1);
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
            {MAPS_API_KEY ? (
              <APIProvider
                apiKey={MAPS_API_KEY}
                libraries={['marker', 'routes']}
                language="en"
                region="IN"
              >
                <MapStatusOverlay />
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
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#14233C] p-6 text-center">
                <div className="max-w-md space-y-2">
                  <MapPin className="w-8 h-8 text-[#E8C58E] mx-auto" aria-hidden="true" />
                  <p className="font-serif text-base font-bold text-[#FFFDF9]">
                    Google Maps API key pending configuration
                  </p>
                  <p className="text-xs text-[#D6CFC2]">
                    Add VITE_GOOGLE_MAPS_API_KEY in Settings &gt; Secrets to render the live satellite map.
                  </p>
                </div>
              </div>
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
              disabled={routeLoading || !MAPS_API_KEY}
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
