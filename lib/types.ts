export type DelayLevel = "onTime" | "minor" | "major";

export type DelayInfo = {
  tripId: string | null;
  routeId: string | null;
  routeName: string | null;
  routeColor: string | null;
  routeTextColor: string | null;
  startTime: string | null;
  startDate: string | null;
  destination: string | null;
  vehicleId: string | null;
  delaySec: number | null;
  delaySource: "trip" | "stopTime" | "none";
  stopId: string | null;
  stopName: string | null;
  scheduledArrivalTime: string | null;
  scheduledDepartureTime: string | null;
  timestamp: number | null;
  timetable: TimetableStop[];
};

export type TimetableStop = {
  stopId: string;
  stopName: string | null;
  arrivalTime: string;
  departureTime: string;
  stopSequence: number;
  isDelaySource: boolean;
};

export type DelayResponse = {
  fetchedAt: string;
  feedTimestamp: number | null;
  count: number;
  trips: DelayInfo[];
};

export type DelayErrorResponse = {
  error: string;
};

export type SignageDeparture = {
  operator: "岡電バス" | "宇野バス";
  operatorColor: string;
  tripId: string;
  routeId: string | null;
  routeName: string | null;
  routeColor: string | null;
  routeTextColor: string | null;
  destination: string | null;
  stopId: string;
  stopName: string | null;
  serviceDateLabel: string | null;
  scheduledTime: string;
  expectedTime: string;
  delaySec: number | null;
  realtime: boolean;
  vehicleId: string | null;
  vehicleLocation: VehicleLocation | null;
  routeStripStops: VehicleLocationStop[];
  minutesUntilArrival: number;
  accessGuide: AccessGuide;
};

export type AccessGuide = {
  label: "間に合う" | "走ったら間に合う" | "間に合わない可能性あり" | "間に合わない";
  description: string;
  tone: "safe" | "run" | "warning" | "danger";
};

export type VehicleLocation = {
  vehicleId: string | null;
  vehicleLabel: string | null;
  status: "incoming" | "stopped" | "inTransit" | "unknown";
  statusLabel: string;
  currentStopSequence: number | null;
  currentStopId: string | null;
  currentStopName: string | null;
  previousStopName: string | null;
  nextStopName: string | null;
  description: string;
  latitude: number | null;
  longitude: number | null;
  timestamp: number | null;
  nearbyStops: VehicleLocationStop[];
};

export type VehicleLocationStop = {
  stopId: string;
  stopName: string | null;
  stopSequence: number;
  relation: "passed" | "current" | "next" | "future" | "target";
};

export type SignagePanel = {
  id: "okayama" | "fujiwara";
  title: string;
  subtitle: string;
  stopIds: string[];
  departures: SignageDeparture[];
};

export type SignageResponse = {
  fetchedAt: string;
  feedTimestamp: number | null;
  panels: SignagePanel[];
};
