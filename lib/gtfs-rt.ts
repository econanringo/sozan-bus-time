import GtfsRealtimeBindings from "gtfs-realtime-bindings";
import type { transit_realtime } from "gtfs-realtime-bindings";
import {
  buildTimetable,
  loadStaticGtfsData,
  type StaticGtfsData,
} from "./gtfs-static";
import type { DelayInfo, DelayResponse } from "./types";

type NumericValue = number | { toNumber: () => number };
type TripUpdate = transit_realtime.ITripUpdate;
type StopTimeUpdate = transit_realtime.TripUpdate.IStopTimeUpdate;
type StopTimeEvent = transit_realtime.TripUpdate.IStopTimeEvent;

const GTFS_RT_URL = "https://loc.bus-vision.jp/realtime/okaden_trip_update.bin";

export async function loadTripUpdates(): Promise<DelayResponse> {
  const staticGtfsData = await loadStaticGtfsData();
  const feedUrl = new URL(GTFS_RT_URL);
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
      `GTFS-RT feed request failed: ${response.status} ${response.statusText}`,
    );
  }

  const buffer = await response.arrayBuffer();
  const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(
    new Uint8Array(buffer),
  );

  const trips = feed.entity
    .filter((entity) => entity.tripUpdate)
    .map((entity) => normalizeTripUpdate(entity.tripUpdate!, staticGtfsData));

  return {
    fetchedAt: new Date().toISOString(),
    feedTimestamp: toNullableNumber(feed.header?.timestamp),
    count: trips.length,
    trips,
  };
}

function normalizeTripUpdate(
  tripUpdate: TripUpdate,
  staticGtfsData: StaticGtfsData,
): DelayInfo {
  const fallbackDelay = findStopTimeDelay(tripUpdate.stopTimeUpdate ?? []);
  const tripDelay = readNumberField(tripUpdate, "delay");
  const tripId = blankToNull(tripUpdate.trip?.tripId);
  const staticTrip = tripId ? staticGtfsData.tripsById.get(tripId) : undefined;
  const routeId = blankToNull(tripUpdate.trip?.routeId) ?? staticTrip?.route_id ?? null;
  const staticRoute = routeId ? staticGtfsData.routesById.get(routeId) : undefined;
  const stopId = tripDelay !== null ? null : fallbackDelay.stopId;
  const timetable = buildTimetable(tripId, stopId, staticGtfsData);
  const scheduledStop = stopId
    ? timetable.find((stop) => stop.stopId === stopId)
    : undefined;

  return {
    tripId,
    routeId,
    routeName: getRouteName(staticRoute),
    routeColor: blankToNull(staticRoute?.route_color),
    routeTextColor: blankToNull(staticRoute?.route_text_color),
    startTime: blankToNull(tripUpdate.trip?.startTime),
    startDate: blankToNull(tripUpdate.trip?.startDate),
    destination: blankToNull(staticTrip?.trip_headsign),
    vehicleId: blankToNull(tripUpdate.vehicle?.id),
    delaySec: tripDelay ?? fallbackDelay.delaySec,
    delaySource: tripDelay !== null ? "trip" : fallbackDelay.source,
    stopId,
    stopName: stopId ? staticGtfsData.stopsById.get(stopId)?.stop_name ?? null : null,
    scheduledArrivalTime: scheduledStop?.arrivalTime ?? null,
    scheduledDepartureTime: scheduledStop?.departureTime ?? null,
    timestamp: toNullableNumber(tripUpdate.timestamp),
    timetable,
  };
}

function findStopTimeDelay(stopTimeUpdates: StopTimeUpdate[]): {
  delaySec: number | null;
  source: DelayInfo["delaySource"];
  stopId: string | null;
} {
  for (let index = stopTimeUpdates.length - 1; index >= 0; index -= 1) {
    const stopTimeUpdate = stopTimeUpdates[index];
    const delaySec =
      readDelay(stopTimeUpdate.departure) ?? readDelay(stopTimeUpdate.arrival);

    if (delaySec !== null) {
      return {
        delaySec,
        source: "stopTime",
        stopId: blankToNull(stopTimeUpdate.stopId),
      };
    }
  }

  return {
    delaySec: null,
    source: "none",
    stopId: null,
  };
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

function blankToNull(value: string | null | undefined): string | null {
  return value && value.length > 0 ? value : null;
}

function getRouteName(
  route: { route_short_name: string; route_long_name: string } | undefined,
): string | null {
  if (!route) {
    return null;
  }

  return blankToNull(route.route_short_name) ?? blankToNull(route.route_long_name);
}
