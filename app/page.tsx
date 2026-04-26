"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  SignageDeparture,
  SignagePanel,
  SignageResponse,
  VehicleLocation,
  VehicleLocationStop,
} from "@/lib/types";

const REFRESH_MS = 30_000;

type FetchState = {
  data: SignageResponse | null;
  error: string | null;
  loading: boolean;
  refreshing: boolean;
};

export default function Home() {
  const [state, setState] = useState<FetchState>({
    data: null,
    error: null,
    loading: true,
    refreshing: false,
  });
  const [nextRefreshAt, setNextRefreshAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [showHeaderDetails, setShowHeaderDetails] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let timeoutId: number | undefined;

    async function loadDelays() {
      if (!cancelled) {
        setState((current) => ({ ...current, refreshing: true }));
      }

      try {
        const response = await fetch(`/api/signage?_=${Date.now()}`, {
          cache: "no-store",
        });
        const body = await response.json();

        if (!response.ok) {
          throw new Error(
            typeof body?.error === "string"
              ? body.error
              : "サイネージ情報の取得に失敗しました。",
          );
        }

        if (!cancelled) {
          setState({
            data: body as SignageResponse,
            error: null,
            loading: false,
            refreshing: false,
          });
        }
      } catch (error) {
        if (!cancelled) {
          setState((current) => ({
            data: current.data,
            error:
              error instanceof Error
                ? error.message
                : "サイネージ情報の取得に失敗しました。",
            loading: false,
            refreshing: false,
          }));
        }
      } finally {
        if (!cancelled) {
          setNextRefreshAt(Date.now() + REFRESH_MS);
          timeoutId = window.setTimeout(loadDelays, REFRESH_MS);
        }
      }
    }

    loadDelays();

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(intervalId);
  }, []);

  const departureCount = useMemo(() => {
    return (
      state.data?.panels.reduce(
        (count, panel) => count + panel.departures.length,
        0,
      ) ?? 0
    );
  }, [state.data?.panels]);

  const refreshProgress = useMemo(() => {
    if (state.refreshing || nextRefreshAt === null) {
      return 100;
    }

    const remainingMs = Math.max(0, nextRefreshAt - now);
    return Math.min(100, ((REFRESH_MS - remainingMs) / REFRESH_MS) * 100);
  }, [nextRefreshAt, now, state.refreshing]);

  const secondsUntilRefresh =
    nextRefreshAt === null ? null : Math.max(0, Math.ceil((nextRefreshAt - now) / 1000));

  return (
    <main className="min-h-screen bg-slate-950 px-3 py-8 text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-384 flex-col gap-6">
        <header className="rounded-3xl border border-white/10 bg-white/10 p-6 shadow-2xl shadow-black/20 backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.3em] text-cyan-300">
              GTFS-Realtime
            </span>
            <button
              type="button"
              className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/20"
              onClick={() => setShowHeaderDetails((current) => !current)}
            >
              {showHeaderDetails ? "情報を隠す" : "情報を表示"}
            </button>
          </div>
          {showHeaderDetails ? (
            <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  浜本町 バスサイネージ
                </h1>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
                  岡山駅方面と藤原団地方面の次発案内を、GTFS時刻表とGTFS-Realtimeで表示します。
                </p>
              </div>
              <div className="grid gap-2 text-sm text-slate-300">
                <StatusPill loading={state.loading} error={state.error} />
                <p>表示便数: {departureCount} 件</p>
                <p>最終更新: {formatDateTime(state.data?.fetchedAt)}</p>
                <p>Feed時刻: {formatUnixTime(state.data?.feedTimestamp)}</p>
              </div>
            </div>
          ) : null}
          <RefreshProgressBar
            progress={refreshProgress}
            refreshing={state.refreshing}
            secondsUntilRefresh={secondsUntilRefresh}
          />
        </header>

        {state.loading ? (
          <MessageCard title="読み込み中" message="サイネージ情報を生成しています。" />
        ) : null}

        {state.error ? (
          <MessageCard
            title="エラー"
            message={state.error}
            className="border-rose-400/30 bg-rose-500/10 text-rose-100"
          />
        ) : null}

        {!state.loading && !state.error && departureCount === 0 ? (
          <MessageCard title="発車案内なし" message="今後の発車予定が見つかりませんでした。" />
        ) : null}

        <section className="grid gap-4 2xl:grid-cols-2">
          {state.data?.panels.map((panel) => (
            <SignagePanelCard key={panel.id} panel={panel} />
          ))}
        </section>
      </div>
    </main>
  );
}

function SignagePanelCard({ panel }: { panel: SignagePanel }) {
  const panelVehicleLocations = panel.departures
    .filter((departure) => departure.vehicleLocation !== null)
    .map((departure) => ({
      location: departure.vehicleLocation as VehicleLocation,
      color: departure.operatorColor,
    }));

  return (
    <article className="min-w-0 rounded-3xl border border-white/10 bg-white/[0.07] p-4 shadow-xl shadow-black/10 sm:p-5">
      <div className="border-b border-white/10 pb-4">
        <p className="text-sm font-semibold uppercase tracking-[0.25em] text-cyan-300">
          {panel.title}
        </p>
        <h2 className="mt-2 text-3xl font-bold text-white">{panel.subtitle}</h2>
      </div>

      <div className="mt-5 grid gap-3">
        {panel.departures.map((departure, index) => (
          <DepartureRow
            key={`${departure.tripId}-${departure.stopId}-${departure.scheduledTime}`}
            departure={departure}
            primary={index === 0}
            panelVehicleLocations={index === 0 ? panelVehicleLocations : []}
          />
        ))}
      </div>
    </article>
  );
}

function DepartureRow({
  departure,
  primary,
  panelVehicleLocations,
}: {
  departure: SignageDeparture;
  primary: boolean;
  panelVehicleLocations: PanelVehicleLocation[];
}) {
  const badge = getDelayBadge(departure.delaySec);
  const accessClassName = getAccessGuideClassName(departure.accessGuide.tone);
  const routeStyle = getRouteStyle(departure.routeColor, departure.routeTextColor);

  return (
    <div
      className={`min-w-0 rounded-2xl border border-white/10 ${
        primary ? "bg-cyan-400/10 p-4 sm:p-5" : "bg-slate-950/35 p-4"
      }`}
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full px-3 py-1 text-xs font-bold text-white"
              style={{ backgroundColor: departure.operatorColor }}
            >
              {departure.operator}
            </span>
            <span
              className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-300"
              style={routeStyle}
            >
              {departure.routeName ?? `Route ${departure.routeId ?? "不明"}`}
            </span>
            <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-medium text-slate-300">
              行き先 {departure.destination ?? "不明"}
            </span>
            <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-medium text-slate-300">
              {departure.realtime ? "リアルタイム" : "時刻表"}
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            {departure.serviceDateLabel ? (
              <p className="pb-2 text-lg font-semibold text-cyan-200">
                {departure.serviceDateLabel}
              </p>
            ) : null}
            <p className={`${primary ? "text-5xl" : "text-3xl"} font-bold text-white`}>
              {formatClockTime(departure.expectedTime)}
            </p>
            {departure.expectedTime !== departure.scheduledTime ? (
              <p className="pb-1 text-sm text-slate-400">
                定刻 {formatClockTime(departure.scheduledTime)}
              </p>
            ) : null}
          </div>
        </div>
        <div className={`w-full rounded-2xl px-5 py-4 text-right lg:w-56 ${accessClassName}`}>
          <p className="text-sm font-semibold">{departure.minutesUntilArrival}分後</p>
          <p className="mt-1 text-xl font-bold">{departure.accessGuide.label}</p>
          {departure.delaySec !== null ? (
            <p className={`mt-3 rounded-full px-2 py-1 text-xs ${badge.className}`}>
              遅延 {formatDelay(departure.delaySec)}
            </p>
          ) : null}
        </div>
      </div>
      {primary ? (
        <VehiclePositionView
          locations={panelVehicleLocations}
          stops={departure.routeStripStops}
        />
      ) : null}
    </div>
  );
}

function VehiclePositionView({
  locations,
  stops,
}: {
  locations: PanelVehicleLocation[];
  stops: VehicleLocationStop[];
}) {
  if (stops.length === 0) {
    return null;
  }

  return (
    <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 p-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
            Bus Position
          </p>
          <p className="mt-1 text-sm font-semibold text-white">
            {locations.length > 0
              ? `${locations.length}台の接近情報があります`
              : "まだこのバスは近くにいません。"}
          </p>
        </div>
        {locations.length > 0 ? (
          <span className="w-fit rounded-full bg-cyan-400/15 px-3 py-1 text-xs font-semibold text-cyan-100">
            BUS {locations.length}台
          </span>
        ) : null}
      </div>
      <BusRouteStrip stops={stops} locations={locations} />
    </div>
  );
}

function BusRouteStrip({
  stops,
  locations,
}: {
  stops: VehicleLocationStop[];
  locations: PanelVehicleLocation[];
}) {
  const busMarkers = locations
    .map((location) => getBusMarkerPosition(location, stops))
    .filter((marker): marker is BusMarker => marker !== null);

  return (
    <div className="mt-4 overflow-x-auto rounded-2xl bg-black/50 px-3 py-5">
      <div className="relative min-w-[360px]">
        <div className="absolute left-6 right-6 top-9 h-1 bg-slate-500" />
        <ol
          className="relative z-10 grid"
          style={{ gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))` }}
        >
          {stops.map((stop) => (
            <RouteStopNode
              key={`${stop.stopSequence}-${stop.stopId}`}
              stop={stop}
              showBus={false}
            />
          ))}
        </ol>
        {busMarkers.map((marker, index) => (
          <div
            key={`${marker.leftPercent}-${index}`}
            className="absolute z-20 h-5 w-12 -translate-x-1/2 animate-pulse rounded-sm border border-white/80 shadow-lg shadow-black/50"
            style={{
              backgroundColor: marker.color,
              left: `${marker.leftPercent}%`,
              top: `${index * 1.6}rem`,
            }}
            aria-label="接近中のバス"
          >
          </div>
        ))}
      </div>
    </div>
  );
}

type BusMarker = {
  leftPercent: number;
  color: string;
};

function getBusMarkerPosition(
  item: PanelVehicleLocation,
  stops: VehicleLocationStop[],
): BusMarker | null {
  const { location } = item;
  const vehicleIndex = stops.findIndex(
    (stop) =>
      stop.stopSequence === location.currentStopSequence ||
      stop.stopId === location.currentStopId,
  );

  if (vehicleIndex < 0) {
    return null;
  }

  const positionIndex =
    location.status === "inTransit" && vehicleIndex > 0
      ? vehicleIndex - 0.5
      : vehicleIndex;

  return {
    leftPercent: (positionIndex / Math.max(stops.length - 1, 1)) * 100,
    color: item.color,
  };
}

type PanelVehicleLocation = {
  location: VehicleLocation;
  color: string;
};

function RouteStopNode({
  stop,
  showBus,
}: {
  stop: VehicleLocationStop;
  showBus: boolean;
}) {
  const isTarget = stop.relation === "target";
  const dotClassName = isTarget
    ? "border-cyan-200 bg-cyan-400 shadow-cyan-500/40"
    : "border-white bg-slate-950";
  const labelClassName = isTarget
    ? "border-cyan-200 bg-cyan-500 text-white"
    : "border-white/40 bg-black text-white";

  return (
    <li className="relative flex flex-col items-center gap-2 text-center">
      <div className="h-7">
        {showBus ? (
          <span className="inline-flex rounded-md border border-red-200 bg-red-500 px-3 py-1 text-xs font-black text-white shadow-lg shadow-red-950/50">
            BUS
          </span>
        ) : null}
      </div>
      <span className={`h-5 w-5 rounded-full border-2 shadow-lg ${dotClassName}`} />
      <span
        className={`max-w-24 rounded-md border px-2 py-1 text-[10px] font-bold leading-tight sm:text-xs ${labelClassName}`}
      >
        {stop.stopName ?? stop.stopId}
      </span>
      <span className="text-[10px] font-semibold text-slate-500">
        {isTarget ? "当停留所" : "手前"}
      </span>
    </li>
  );
}

function MessageCard({
  title,
  message,
  className = "border-white/10 bg-white/[0.07] text-slate-200",
}: {
  title: string;
  message: string;
  className?: string;
}) {
  return (
    <div className={`rounded-2xl border p-5 ${className}`}>
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm opacity-80">{message}</p>
    </div>
  );
}

function getAccessGuideClassName(
  tone: SignageDeparture["accessGuide"]["tone"],
): string {
  if (tone === "safe") {
    return "bg-emerald-100 text-emerald-900";
  }

  if (tone === "run") {
    return "bg-amber-100 text-amber-950";
  }

  if (tone === "warning") {
    return "bg-orange-100 text-orange-950";
  }

  return "bg-rose-100 text-rose-900";
}

function StatusPill({ loading, error }: { loading: boolean; error: string | null }) {
  const label = loading ? "更新中" : error ? "取得エラー" : "自動更新中";
  const className = loading
    ? "bg-cyan-400/15 text-cyan-200"
    : error
      ? "bg-rose-400/15 text-rose-200"
      : "bg-emerald-400/15 text-emerald-200";

  return (
    <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${className}`}>
      {label}
    </span>
  );
}

function RefreshProgressBar({
  progress,
  refreshing,
  secondsUntilRefresh,
}: {
  progress: number;
  refreshing: boolean;
  secondsUntilRefresh: number | null;
}) {
  const label = refreshing
    ? "最新データを取得中"
    : secondsUntilRefresh === null
      ? "次回更新を準備中"
      : `次回更新まで ${secondsUntilRefresh} 秒`;

  return (
    <div className="mt-6">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
        <span>{label}</span>
        <span>30秒ごとに自動更新</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
            refreshing ? "bg-cyan-300" : "bg-cyan-400"
          }`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}

function getDelayBadge(delaySec: number | null): {
  label: string;
  className: string;
} {
  if (delaySec === null) {
    return {
      label: "遅延情報なし",
      className: "bg-slate-200 text-slate-700",
    };
  }

  if (delaySec < 60) {
    return {
      label: "定刻圏内",
      className: "bg-emerald-100 text-emerald-800",
    };
  }

  if (delaySec < 300) {
    return {
      label: "小幅遅延",
      className: "bg-amber-100 text-amber-900",
    };
  }

  return {
    label: "大幅遅延",
    className: "bg-rose-100 text-rose-800",
  };
}

function formatDelay(delaySec: number | null): string {
  if (delaySec === null) {
    return "不明";
  }

  if (delaySec === 0) {
    return "定刻";
  }

  const absSeconds = Math.abs(delaySec);
  const minutes = Math.floor(absSeconds / 60);
  const seconds = absSeconds % 60;
  const prefix = delaySec < 0 ? "早発 " : "+";

  if (minutes === 0) {
    return `${prefix}${seconds} 秒`;
  }

  if (seconds === 0) {
    return `${prefix}${minutes} 分`;
  }

  return `${prefix}${minutes} 分 ${seconds} 秒`;
}

function formatClockTime(time: string): string {
  const [hours = "00", minutes = "00"] = time.split(":");
  return `${hours}:${minutes}`;
}

function getRouteStyle(
  routeColor: string | null,
  routeTextColor: string | null,
): { backgroundColor: string; color: string } | undefined {
  const backgroundColor = normalizeHexColor(routeColor);

  if (!backgroundColor) {
    return undefined;
  }

  return {
    backgroundColor,
    color: normalizeHexColor(routeTextColor) ?? "#000000",
  };
}

function normalizeHexColor(value: string | null): string | null {
  if (!value) {
    return null;
  }

  return value.startsWith("#") ? value : `#${value}`;
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) {
    return "未取得";
  }

  return new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "short",
    timeStyle: "medium",
  }).format(new Date(value));
}

function formatUnixTime(value: number | null | undefined): string {
  if (!value) {
    return "不明";
  }

  return formatDateTime(new Date(value * 1000).toISOString());
}
