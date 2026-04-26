import GtfsRealtimeBindings from "gtfs-realtime-bindings";
import type { transit_realtime } from "gtfs-realtime-bindings";
import { buildTimetable, type StaticGtfsData } from "./gtfs-static";
import type { VehicleLocation, VehicleLocationStop } from "./types";

type NumericValue = number | { toNumber: () => number };
type VehiclePosition = transit_realtime.IVehiclePosition;

const GTFS_RT_VEHICLE_POSITION_URL =
  "https://loc.bus-vision.jp/realtime/okaden_vpos_update.bin";

export async function loadVehicleLocations(
  staticGtfsData: StaticGtfsData,
  url = GTFS_RT_VEHICLE_POSITION_URL,
): Promise<Map<string, VehicleLocation>> {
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
      `VehiclePosition feed request failed: ${response.status} ${response.statusText}`,
    );
  }

  const buffer = await response.arrayBuffer();
  const feed = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(
    new Uint8Array(buffer),
  );

  return new Map(
    feed.entity
      .filter((entity) => entity.vehicle?.trip?.tripId)
      .map((entity) => {
        const vehicle = entity.vehicle!;
        return [
          vehicle.trip!.tripId!,
          normalizeVehicleLocation(vehicle, staticGtfsData),
        ];
      }),
  );
}

function normalizeVehicleLocation(
  vehiclePosition: VehiclePosition,
  staticGtfsData: StaticGtfsData,
): VehicleLocation {
  const tripId = vehiclePosition.trip?.tripId ?? null;
  const currentStopSequence = readNumberField(
    vehiclePosition,
    "currentStopSequence",
  );
  const currentStopId = blankToNull(vehiclePosition.stopId);
  const currentStatus = vehiclePosition.currentStatus ?? null;
  const timetable = buildTimetable(tripId, currentStopId, staticGtfsData);
  const currentStop =
    findStopBySequence(timetable, currentStopSequence) ??
    timetable.find((stop) => stop.stopId === currentStopId);
  const previousStop =
    currentStopSequence !== null
      ? findStopBySequence(timetable, currentStopSequence - 1)
      : null;
  const nextStop =
    currentStatus === 2
      ? currentStop
      : currentStopSequence !== null
        ? findStopBySequence(timetable, currentStopSequence + 1)
        : null;
  const nearbyStops = buildNearbyStops(timetable, currentStopSequence, currentStatus);

  return {
    vehicleId: blankToNull(vehiclePosition.vehicle?.id),
    vehicleLabel: blankToNull(vehiclePosition.vehicle?.label),
    status: normalizeStatus(currentStatus),
    statusLabel: formatStatusLabel(currentStatus),
    currentStopSequence,
    currentStopId,
    currentStopName: currentStop?.stopName ?? null,
    previousStopName: previousStop?.stopName ?? null,
    nextStopName: nextStop?.stopName ?? null,
    description: formatLocationDescription({
      status: currentStatus,
      currentStopName: currentStop?.stopName ?? null,
      previousStopName: previousStop?.stopName ?? null,
      nextStopName: nextStop?.stopName ?? null,
    }),
    latitude: vehiclePosition.position?.latitude ?? null,
    longitude: vehiclePosition.position?.longitude ?? null,
    timestamp: toNullableNumber(vehiclePosition.timestamp),
    nearbyStops,
  };
}

function buildNearbyStops(
  timetable: ReturnType<typeof buildTimetable>,
  currentStopSequence: number | null,
  currentStatus: number | null,
): VehicleLocationStop[] {
  if (currentStopSequence === null) {
    return [];
  }

  return timetable
    .filter(
      (stop) =>
        stop.stopSequence >= currentStopSequence - 3 &&
        stop.stopSequence <= currentStopSequence + 3,
    )
    .map((stop) => ({
      stopId: stop.stopId,
      stopName: stop.stopName,
      stopSequence: stop.stopSequence,
      relation: getStopRelation(stop.stopSequence, currentStopSequence, currentStatus),
    }));
}

function getStopRelation(
  stopSequence: number,
  currentStopSequence: number,
  currentStatus: number | null,
): VehicleLocationStop["relation"] {
  if (stopSequence < currentStopSequence) {
    return "passed";
  }

  if (stopSequence === currentStopSequence) {
    return currentStatus === 2 ? "next" : "current";
  }

  return "future";
}

function findStopBySequence(
  timetable: ReturnType<typeof buildTimetable>,
  stopSequence: number | null,
) {
  if (stopSequence === null) {
    return null;
  }

  return timetable.find((stop) => stop.stopSequence === stopSequence) ?? null;
}

function normalizeStatus(status: number | null): VehicleLocation["status"] {
  if (status === 0) {
    return "incoming";
  }

  if (status === 1) {
    return "stopped";
  }

  if (status === 2) {
    return "inTransit";
  }

  return "unknown";
}

function formatStatusLabel(status: number | null): string {
  if (status === 0) {
    return "まもなく到着";
  }

  if (status === 1) {
    return "停車中";
  }

  if (status === 2) {
    return "走行中";
  }

  return "位置情報あり";
}

function formatLocationDescription({
  status,
  currentStopName,
  previousStopName,
  nextStopName,
}: {
  status: number | null;
  currentStopName: string | null;
  previousStopName: string | null;
  nextStopName: string | null;
}): string {
  if (status === 1 && currentStopName) {
    return `${currentStopName}に停車中`;
  }

  if (status === 0 && currentStopName) {
    return `${currentStopName}に接近中`;
  }

  if (status === 2 && previousStopName && nextStopName) {
    return `${previousStopName}から${nextStopName}へ走行中`;
  }

  if (status === 2 && nextStopName) {
    return `${nextStopName}へ走行中`;
  }

  return "現在位置を取得中";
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
