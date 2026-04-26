import { readFile } from "node:fs/promises";
import path from "node:path";
import type { TimetableStop } from "./types";

export type RouteRow = {
  route_id: string;
  route_short_name: string;
  route_long_name: string;
  route_color: string;
  route_text_color: string;
};

export type TripRow = {
  route_id: string;
  service_id: string;
  trip_id: string;
  trip_headsign: string;
};

export type StopRow = {
  stop_id: string;
  stop_name: string;
};

export type StopTimeRow = {
  trip_id: string;
  arrival_time: string;
  departure_time: string;
  stop_id: string;
  stop_sequence: string;
  stop_headsign: string;
};

export type CalendarRow = {
  service_id: string;
  monday: string;
  tuesday: string;
  wednesday: string;
  thursday: string;
  friday: string;
  saturday: string;
  sunday: string;
  start_date: string;
  end_date: string;
};

export type CalendarDateRow = {
  service_id: string;
  date: string;
  exception_type: string;
};

export type StaticGtfsData = {
  routesById: Map<string, RouteRow>;
  tripsById: Map<string, TripRow>;
  stopsById: Map<string, StopRow>;
  stopTimesByTripId: Map<string, StopTimeRow[]>;
  stopTimesByStopId: Map<string, StopTimeRow[]>;
  calendarByServiceId: Map<string, CalendarRow>;
  calendarDatesByDate: Map<string, CalendarDateRow[]>;
};

const GTFS_STATIC_ROOT_DIR = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  "data",
);

const staticGtfsDataPromises = new Map<string, Promise<StaticGtfsData>>();

export function loadStaticGtfsData(
  feedName: "okaden" | "unobus" = "okaden",
): Promise<StaticGtfsData> {
  const cached = staticGtfsDataPromises.get(feedName);

  if (cached) {
    return cached;
  }

  const promise = readStaticGtfsData(feedName);
  staticGtfsDataPromises.set(feedName, promise);
  return promise;
}

export function buildTimetable(
  tripId: string | null,
  delaySourceStopId: string | null,
  data: StaticGtfsData,
): TimetableStop[] {
  if (!tripId) {
    return [];
  }

  return (data.stopTimesByTripId.get(tripId) ?? []).map((stopTime) => ({
    stopId: stopTime.stop_id,
    stopName: data.stopsById.get(stopTime.stop_id)?.stop_name ?? null,
    arrivalTime: stopTime.arrival_time,
    departureTime: stopTime.departure_time,
    stopSequence: Number(stopTime.stop_sequence),
    isDelaySource: delaySourceStopId === stopTime.stop_id,
  }));
}

async function readStaticGtfsData(
  feedName: "okaden" | "unobus",
): Promise<StaticGtfsData> {
  const [routes, trips, stops, stopTimes, calendars, calendarDates] =
    await Promise.all([
    readCsv<RouteRow>(feedName, "routes.txt"),
    readCsv<TripRow>(feedName, "trips.txt"),
    readCsv<StopRow>(feedName, "stops.txt"),
    readCsv<StopTimeRow>(feedName, "stop_times.txt"),
    readCsv<CalendarRow>(feedName, "calendar.txt"),
    readCsv<CalendarDateRow>(feedName, "calendar_dates.txt"),
  ]);

  return {
    routesById: new Map(routes.map((route) => [route.route_id, route])),
    tripsById: new Map(trips.map((trip) => [trip.trip_id, trip])),
    stopsById: new Map(stops.map((stop) => [stop.stop_id, stop])),
    stopTimesByTripId: groupStopTimesByTripId(stopTimes),
    stopTimesByStopId: groupStopTimesByStopId(stopTimes),
    calendarByServiceId: new Map(
      calendars.map((calendar) => [calendar.service_id, calendar]),
    ),
    calendarDatesByDate: groupCalendarDatesByDate(calendarDates),
  };
}

async function readCsv<T extends Record<string, string>>(
  feedName: "okaden" | "unobus",
  fileName: string,
): Promise<T[]> {
  const text = await readFile(
    path.join(GTFS_STATIC_ROOT_DIR, feedName, fileName),
    "utf8",
  );
  const [headerLine, ...lines] = text.trim().split(/\r?\n/);
  const headers = parseCsvLine(headerLine);

  return lines.map((line) => {
    const values = parseCsvLine(line);
    return Object.fromEntries(
      headers.map((header, index) => [header, values[index] ?? ""]),
    ) as T;
  });
}

function groupStopTimesByTripId(
  stopTimes: StopTimeRow[],
): Map<string, StopTimeRow[]> {
  const grouped = new Map<string, StopTimeRow[]>();

  for (const stopTime of stopTimes) {
    const entries = grouped.get(stopTime.trip_id) ?? [];
    entries.push(stopTime);
    grouped.set(stopTime.trip_id, entries);
  }

  for (const entries of grouped.values()) {
    entries.sort((a, b) => Number(a.stop_sequence) - Number(b.stop_sequence));
  }

  return grouped;
}

function groupStopTimesByStopId(
  stopTimes: StopTimeRow[],
): Map<string, StopTimeRow[]> {
  const grouped = new Map<string, StopTimeRow[]>();

  for (const stopTime of stopTimes) {
    const entries = grouped.get(stopTime.stop_id) ?? [];
    entries.push(stopTime);
    grouped.set(stopTime.stop_id, entries);
  }

  for (const entries of grouped.values()) {
    entries.sort((a, b) => timeToSeconds(a.departure_time) - timeToSeconds(b.departure_time));
  }

  return grouped;
}

function groupCalendarDatesByDate(
  calendarDates: CalendarDateRow[],
): Map<string, CalendarDateRow[]> {
  const grouped = new Map<string, CalendarDateRow[]>();

  for (const calendarDate of calendarDates) {
    const entries = grouped.get(calendarDate.date) ?? [];
    entries.push(calendarDate);
    grouped.set(calendarDate.date, entries);
  }

  return grouped;
}

function timeToSeconds(time: string): number {
  const [hours = "0", minutes = "0", seconds = "0"] = time.split(":");
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    const nextCharacter = line[index + 1];

    if (character === '"' && inQuotes && nextCharacter === '"') {
      current += '"';
      index += 1;
      continue;
    }

    if (character === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (character === "," && !inQuotes) {
      values.push(current);
      current = "";
      continue;
    }

    current += character;
  }

  values.push(current);
  return values;
}
