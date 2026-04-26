import GtfsRealtimeBindings from "gtfs-realtime-bindings";
import type { transit_realtime } from "gtfs-realtime-bindings";
import {
  loadStaticGtfsData,
  type StaticGtfsData,
} from "./gtfs-static";
import { loadVehicleLocations } from "./vehicle-position";
import type {
  SignageDeparture,
  SignageResponse,
  VehicleLocation,
} from "./types";

type TripUpdate = transit_realtime.ITripUpdate;
type StopTimeEvent = transit_realtime.TripUpdate.IStopTimeEvent;
type NumericValue = number | { toNumber: () => number };
type RealtimeTripInfo = {
  delaySec: number | null;
  vehicleId: string | null;
  delayByStopId: Map<string, number>;
  delayByStopSequence: Map<number, number>;
};
type SignageSource = {
  operator: SignageDeparture["operator"];
  operatorColor: string;
  stopIds: readonly string[];
  staticGtfsData: StaticGtfsData;
  realtimeByTripId: Map<string, RealtimeTripInfo>;
  vehicleLocationsByTripId: Map<string, VehicleLocation>;
};

const SIGNAGE_DEPARTURE_LIMIT = 6;
const OKADEN_TRIP_UPDATE_URL =
  "https://loc.bus-vision.jp/realtime/okaden_trip_update.bin";
const OKADEN_VEHICLE_POSITION_URL =
  "https://loc.bus-vision.jp/realtime/okaden_vpos_update.bin";
const UNO_BUS_TRIP_UPDATE_URL =
  "https://api-public.odpt.org/api/v4/gtfs/realtime/odpt_UnoBus_AllLines_trip_update";
const UNO_BUS_VEHICLE_POSITION_URL =
  "https://api-public.odpt.org/api/v4/gtfs/realtime/odpt_UnoBus_AllLines_vehicle";
const MISASAO_SIGNAGE_PANELS = [
  {
    id: "okayama",
    title: "操山エリア",
    subtitle: "岡山駅方面",
  },
  {
    id: "fujiwara",
    title: "操山エリア",
    subtitle: "東岡山・藤原団地方面",
  },
] as const;

export async function loadHamamotochoSignage(): Promise<SignageResponse> {
  const [okadenGtfsData, unobusGtfsData, okadenRealtimeData, unobusRealtimeData] =
    await Promise.all([
    loadStaticGtfsData("okaden"),
    loadStaticGtfsData("unobus"),
    loadTripUpdateRealtime(OKADEN_TRIP_UPDATE_URL),
    loadTripUpdateRealtime(UNO_BUS_TRIP_UPDATE_URL),
  ]);
  const [okadenVehicleLocationsByTripId, unobusVehicleLocationsByTripId] =
    await Promise.all([
      loadVehicleLocations(okadenGtfsData, OKADEN_VEHICLE_POSITION_URL),
      loadVehicleLocations(unobusGtfsData, UNO_BUS_VEHICLE_POSITION_URL),
    ]);
  const sourcesByPanel = {
    okayama: [
      {
        operator: "岡電バス",
        operatorColor: "#0ea5e9",
        stopIds: ["165_1"],
        staticGtfsData: okadenGtfsData,
        realtimeByTripId: okadenRealtimeData.tripsById,
        vehicleLocationsByTripId: okadenVehicleLocationsByTripId,
      },
      {
        operator: "宇野バス",
        operatorColor: "#9C4E1F",
        stopIds: ["672_05"],
        staticGtfsData: unobusGtfsData,
        realtimeByTripId: unobusRealtimeData.tripsById,
        vehicleLocationsByTripId: unobusVehicleLocationsByTripId,
      },
    ],
    fujiwara: [
      {
        operator: "岡電バス",
        operatorColor: "#0ea5e9",
        stopIds: ["165_2"],
        staticGtfsData: okadenGtfsData,
        realtimeByTripId: okadenRealtimeData.tripsById,
        vehicleLocationsByTripId: okadenVehicleLocationsByTripId,
      },
      {
        operator: "宇野バス",
        operatorColor: "#9C4E1F",
        stopIds: ["672_03"],
        staticGtfsData: unobusGtfsData,
        realtimeByTripId: unobusRealtimeData.tripsById,
        vehicleLocationsByTripId: unobusVehicleLocationsByTripId,
      },
    ],
  } satisfies Record<(typeof MISASAO_SIGNAGE_PANELS)[number]["id"], SignageSource[]>;
  const now = new Date();

  return {
    fetchedAt: new Date().toISOString(),
    feedTimestamp: okadenRealtimeData.feedTimestamp,
    panels: MISASAO_SIGNAGE_PANELS.map((panel) => ({
      ...panel,
      stopIds: sourcesByPanel[panel.id].flatMap((source) => [...source.stopIds]),
      departures: buildDepartures({
        now,
        sources: sourcesByPanel[panel.id],
      }),
    })),
  };
}

function buildDepartures({
  now,
  sources,
}: {
  now: Date;
  sources: SignageSource[];
}): SignageDeparture[] {
  const departures: Array<SignageDeparture & { sortKey: number }> = [];
  const todaySeconds = toJstSecondsSinceMidnight(now);

  for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
    const dayDepartures = sources.flatMap((source) => {
      const serviceDate = toJstServiceDate(addDays(now, dayOffset));
      const activeServiceIds = getActiveServiceIds(
        serviceDate,
        source.staticGtfsData,
      );
      return collectDeparturesForDay({
        source,
        activeServiceIds,
        minExpectedSeconds: dayOffset === 0 ? todaySeconds - 60 : 0,
        todaySeconds,
        dayOffset,
        serviceDateLabel: formatServiceDateLabel(serviceDate, dayOffset),
        realtimeByTripId: dayOffset === 0 ? source.realtimeByTripId : new Map(),
        vehicleLocationsByTripId:
          dayOffset === 0 ? source.vehicleLocationsByTripId : new Map(),
      });
    });

    departures.push(...dayDepartures);

    if (departures.length >= SIGNAGE_DEPARTURE_LIMIT) {
      break;
    }
  }

  return departures
    .sort((a, b) => a.sortKey - b.sortKey)
    .slice(0, SIGNAGE_DEPARTURE_LIMIT)
    .map((departure) => {
      const { sortKey, ...rest } = departure;
      void sortKey;
      return rest;
    });
}

function collectDeparturesForDay({
  source,
  activeServiceIds,
  minExpectedSeconds,
  todaySeconds,
  dayOffset,
  serviceDateLabel,
  realtimeByTripId,
  vehicleLocationsByTripId,
}: {
  source: SignageSource;
  activeServiceIds: Set<string>;
  minExpectedSeconds: number;
  todaySeconds: number;
  dayOffset: number;
  serviceDateLabel: string | null;
  realtimeByTripId: Map<string, RealtimeTripInfo>;
  vehicleLocationsByTripId: Map<string, VehicleLocation>;
}): Array<SignageDeparture & { sortKey: number }> {
  return source.stopIds.flatMap((stopId) =>
    (source.staticGtfsData.stopTimesByStopId.get(stopId) ?? []).flatMap((stopTime) => {
      const trip = source.staticGtfsData.tripsById.get(stopTime.trip_id);

      if (!trip || !activeServiceIds.has(trip.service_id)) {
        return [];
      }

      const scheduledSeconds = timeToSeconds(stopTime.departure_time);
      const realtime = realtimeByTripId.get(stopTime.trip_id);
      const vehicleLocation = vehicleLocationsByTripId.get(stopTime.trip_id) ?? null;
      const delaySec = getStopSpecificDelay(realtime, stopTime);
      const expectedSeconds = scheduledSeconds + (delaySec ?? 0);

      if (expectedSeconds < minExpectedSeconds) {
        return [];
      }

      const route = source.staticGtfsData.routesById.get(trip.route_id);
      const stop = source.staticGtfsData.stopsById.get(stopTime.stop_id);
      const sortKey = dayOffset * 24 * 3600 + expectedSeconds;
      const minutesUntilArrival = Math.max(
        0,
        Math.ceil((sortKey - todaySeconds) / 60),
      );

      return [
        {
          operator: source.operator,
          operatorColor: source.operatorColor,
          tripId: stopTime.trip_id,
          routeId: trip.route_id,
          routeName: getRouteName(route),
          routeColor: blankToNull(route?.route_color),
          routeTextColor: blankToNull(route?.route_text_color),
          destination:
            blankToNull(stopTime.stop_headsign) ??
            blankToNull(trip.trip_headsign),
          stopId: stopTime.stop_id,
          stopName: stop?.stop_name ?? null,
          serviceDateLabel,
          scheduledTime: stopTime.departure_time,
          expectedTime: secondsToGtfsTime(expectedSeconds),
          delaySec,
          realtime: Boolean(realtime || vehicleLocation),
          vehicleId: realtime?.vehicleId ?? vehicleLocation?.vehicleId ?? null,
          vehicleLocation,
          routeStripStops: buildRouteStripStops(
            source.staticGtfsData,
            stopTime.trip_id,
            Number(stopTime.stop_sequence),
          ),
          minutesUntilArrival,
          accessGuide: buildAccessGuide(source.operator, minutesUntilArrival),
          sortKey,
        },
      ];
    }),
  );
}

function buildRouteStripStops(
  staticGtfsData: StaticGtfsData,
  tripId: string,
  targetStopSequence: number,
): SignageDeparture["routeStripStops"] {
  return (staticGtfsData.stopTimesByTripId.get(tripId) ?? [])
    .filter((stopTime) => {
      const stopSequence = Number(stopTime.stop_sequence);
      return (
        stopSequence >= targetStopSequence - 3 &&
        stopSequence <= targetStopSequence
      );
    })
    .map((stopTime) => {
      const stopSequence = Number(stopTime.stop_sequence);

      return {
        stopId: stopTime.stop_id,
        stopName: staticGtfsData.stopsById.get(stopTime.stop_id)?.stop_name ?? null,
        stopSequence,
        relation: stopSequence === targetStopSequence ? "target" : "future",
      };
    });
}

function buildAccessGuide(
  operator: SignageDeparture["operator"],
  minutesUntilArrival: number,
): SignageDeparture["accessGuide"] {
  if (operator === "岡電バス") {
    if (minutesUntilArrival <= 5) {
      return {
        label: "間に合わない",
        description: "浜本町まではかなり急いでも厳しそうです",
        tone: "danger",
      };
    }

    if (minutesUntilArrival <= 10) {
      return {
        label: "間に合わない可能性あり",
        description: "浜本町まで急いでも間に合わない可能性があります",
        tone: "warning",
      };
    }

    if (minutesUntilArrival < 15) {
      return {
        label: "走ったら間に合う",
        description: "浜本町まで走れば間に合いそうです",
        tone: "run",
      };
    }

    return {
      label: "間に合う",
      description: "浜本町まで余裕を持って向かえます",
      tone: "safe",
    };
  }

  if (minutesUntilArrival <= 1) {
    return {
      label: "間に合わない",
      description: "岡山中央警察署前までは厳しそうです",
      tone: "danger",
    };
  }

  if (minutesUntilArrival <= 6) {
    return {
      label: "間に合わない可能性あり",
      description: "岡山中央警察署前まで急いでも間に合わない可能性があります",
      tone: "warning",
    };
  }

  if (minutesUntilArrival < 10) {
    return {
      label: "走ったら間に合う",
      description: "岡山中央警察署前まで走れば間に合いそうです",
      tone: "run",
    };
  }

  return {
    label: "間に合う",
    description: "岡山中央警察署前まで余裕を持って向かえます",
    tone: "safe",
  };
}

async function loadTripUpdateRealtime(url: string): Promise<{
  feedTimestamp: number | null;
  tripsById: Map<string, RealtimeTripInfo>;
}> {
  const feedUrl = new URL(url);
  feedUrl.searchParams.set("_", Date.now().toString());
  const response = await fetch(feedUrl, {
    cache: "no-store",
    headers: {
      "Cache-Control": "no-cache",
      Pragma: "no-cache",
    },
  });

  if (!response.ok) {
    throw new Error(
      `TripUpdate feed request failed: ${response.status} ${response.statusText}`,
    );
  }

  const buffer = await response.arrayBuffer();
  const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(
    new Uint8Array(buffer),
  );

  return {
    feedTimestamp: toNullableNumber(feed.header?.timestamp),
    tripsById: new Map(
      feed.entity
      .filter((entity) => entity.tripUpdate?.trip?.tripId)
      .map((entity) => {
        const tripUpdate = entity.tripUpdate!;
        return [
          tripUpdate.trip!.tripId!,
          buildRealtimeTripInfo(tripUpdate),
        ];
      }),
    ),
  };
}

function buildRealtimeTripInfo(tripUpdate: TripUpdate): RealtimeTripInfo {
  const delayByStopId = new Map<string, number>();
  const delayByStopSequence = new Map<number, number>();

  for (const stopTimeUpdate of tripUpdate.stopTimeUpdate ?? []) {
    const delay =
      readDelay(stopTimeUpdate.departure) ?? readDelay(stopTimeUpdate.arrival);

    if (delay === null) {
      continue;
    }

    if (stopTimeUpdate.stopId) {
      delayByStopId.set(stopTimeUpdate.stopId, delay);
    }

    if (typeof stopTimeUpdate.stopSequence === "number") {
      delayByStopSequence.set(stopTimeUpdate.stopSequence, delay);
    }
  }

  return {
    delaySec: getTripDelay(tripUpdate),
    vehicleId: blankToNull(tripUpdate.vehicle?.id),
    delayByStopId,
    delayByStopSequence,
  };
}

function getStopSpecificDelay(
  realtime: RealtimeTripInfo | undefined,
  stopTime: { stop_id: string; stop_sequence: string },
): number | null {
  if (!realtime) {
    return null;
  }

  return (
    realtime.delayByStopId.get(stopTime.stop_id) ??
    realtime.delayByStopSequence.get(Number(stopTime.stop_sequence)) ??
    realtime.delaySec
  );
}

function getTripDelay(tripUpdate: TripUpdate): number | null {
  const tripDelay = readNumberField(tripUpdate, "delay");

  if (tripDelay !== null) {
    return tripDelay;
  }

  for (
    let index = (tripUpdate.stopTimeUpdate ?? []).length - 1;
    index >= 0;
    index -= 1
  ) {
    const stopTimeUpdate = tripUpdate.stopTimeUpdate![index];
    const stopDelay =
      readDelay(stopTimeUpdate.departure) ?? readDelay(stopTimeUpdate.arrival);

    if (stopDelay !== null) {
      return stopDelay;
    }
  }

  return null;
}

function readDelay(event: StopTimeEvent | null | undefined): number | null {
  if (!event) {
    return null;
  }

  return readNumberField(event, "delay");
}

function readNumberField<T extends object, K extends keyof T>(
  object: T,
  key: K,
): number | null {
  if (!Object.prototype.hasOwnProperty.call(object, key)) {
    return null;
  }

  const value = object[key];
  return typeof value === "number" ? value : null;
}

function toNullableNumber(value: NumericValue | null | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  return typeof value === "number" ? value : value.toNumber();
}

function getActiveServiceIds(
  serviceDate: { yyyymmdd: string; weekday: keyof WeekdayFlags },
  staticGtfsData: StaticGtfsData,
): Set<string> {
  const activeServiceIds = new Set<string>();

  for (const calendar of staticGtfsData.calendarByServiceId.values()) {
    const inRange =
      calendar.start_date <= serviceDate.yyyymmdd &&
      serviceDate.yyyymmdd <= calendar.end_date;

    if (inRange && calendar[serviceDate.weekday] === "1") {
      activeServiceIds.add(calendar.service_id);
    }
  }

  for (const exception of staticGtfsData.calendarDatesByDate.get(
    serviceDate.yyyymmdd,
  ) ?? []) {
    if (exception.exception_type === "1") {
      activeServiceIds.add(exception.service_id);
    }

    if (exception.exception_type === "2") {
      activeServiceIds.delete(exception.service_id);
    }
  }

  return activeServiceIds;
}

type WeekdayFlags = {
  sunday: string;
  monday: string;
  tuesday: string;
  wednesday: string;
  thursday: string;
  friday: string;
  saturday: string;
};

function toJstServiceDate(date: Date): {
  yyyymmdd: string;
  weekday: keyof WeekdayFlags;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "long",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return {
    yyyymmdd: `${values.year}${values.month}${values.day}`,
    weekday: values.weekday.toLowerCase() as keyof WeekdayFlags,
  };
}

function toJstSecondsSinceMidnight(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tokyo",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return (
    Number(values.hour) * 3600 +
    Number(values.minute) * 60 +
    Number(values.second)
  );
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function formatServiceDateLabel(
  serviceDate: { yyyymmdd: string },
  dayOffset: number,
): string | null {
  if (dayOffset === 0) {
    return null;
  }

  if (dayOffset === 1) {
    return "明日";
  }

  return `${Number(serviceDate.yyyymmdd.slice(4, 6))}/${Number(
    serviceDate.yyyymmdd.slice(6, 8),
  )}`;
}

function timeToSeconds(time: string): number {
  const [hours = "0", minutes = "0", seconds = "0"] = time.split(":");
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

function secondsToGtfsTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds]
    .map((value) => value.toString().padStart(2, "0"))
    .join(":");
}

function getRouteName(
  route: { route_short_name: string; route_long_name: string } | undefined,
): string | null {
  if (!route) {
    return null;
  }

  return blankToNull(route.route_short_name) ?? blankToNull(route.route_long_name);
}

function blankToNull(value: string | null | undefined): string | null {
  return value && value.length > 0 ? value : null;
}
