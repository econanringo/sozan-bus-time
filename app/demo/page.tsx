type DemoTone = "safe" | "run" | "warning" | "danger";

type DemoStop = {
  name: string;
  relation: "before" | "target";
};

type DemoBus = {
  color: string;
  positionIndex: number;
};

type DemoDeparture = {
  operator: "岡電バス" | "宇野バス";
  operatorColor: string;
  routeName: string;
  destination: string;
  stopName: string;
  expectedTime: string;
  scheduledTime?: string;
  minutesUntilArrival: number;
  guideLabel: string;
  guideTone: DemoTone;
  delayLabel?: string;
};

type DemoPanel = {
  id: string;
  title: string;
  subtitle: string;
  stops: DemoStop[];
  buses: DemoBus[];
  departures: DemoDeparture[];
};

const demoPanels: DemoPanel[] = [
  {
    id: "okayama",
    title: "操山エリア",
    subtitle: "岡山駅方面",
    stops: [
      { name: "林病院入口", relation: "before" },
      { name: "OHKハウジングパーク前", relation: "before" },
      { name: "岡山市中区役所前", relation: "before" },
      { name: "岡山中央警察署前", relation: "target" },
    ],
    buses: [
      { color: "#9C4E1F", positionIndex: 1.5 },
      { color: "#0ea5e9", positionIndex: 2.7 },
    ],
    departures: [
      {
        operator: "宇野バス",
        operatorColor: "#9C4E1F",
        routeName: "東岡山線",
        destination: "表町BC・岡山駅方面",
        stopName: "岡山中央警察署前",
        expectedTime: "22:42",
        scheduledTime: "22:40",
        minutesUntilArrival: 8,
        guideLabel: "走ったら間に合う",
        guideTone: "run",
        delayLabel: "+2分",
      },
      {
        operator: "岡電バス",
        operatorColor: "#0ea5e9",
        routeName: "藤原団地・京山線",
        destination: "岡山駅",
        stopName: "浜本町",
        expectedTime: "22:49",
        minutesUntilArrival: 15,
        guideLabel: "間に合う",
        guideTone: "safe",
      },
      {
        operator: "宇野バス",
        operatorColor: "#9C4E1F",
        routeName: "東岡山線",
        destination: "表町BC・岡山駅方面",
        stopName: "岡山中央警察署前",
        expectedTime: "22:55",
        minutesUntilArrival: 21,
        guideLabel: "間に合う",
        guideTone: "safe",
      },
    ],
  },
  {
    id: "east",
    title: "操山エリア",
    subtitle: "東岡山・藤原団地方面",
    stops: [
      { name: "天神町", relation: "before" },
      { name: "後楽園", relation: "before" },
      { name: "蓬莱橋夢二美術館前", relation: "before" },
      { name: "浜本町", relation: "target" },
    ],
    buses: [{ color: "#0ea5e9", positionIndex: 2.35 }],
    departures: [
      {
        operator: "岡電バス",
        operatorColor: "#0ea5e9",
        routeName: "藤原団地・京山線",
        destination: "藤原団地",
        stopName: "浜本町",
        expectedTime: "22:38",
        scheduledTime: "22:35",
        minutesUntilArrival: 6,
        guideLabel: "間に合わない可能性あり",
        guideTone: "warning",
        delayLabel: "+3分",
      },
      {
        operator: "宇野バス",
        operatorColor: "#9C4E1F",
        routeName: "東岡山線",
        destination: "東岡山",
        stopName: "岡山中央警察署前",
        expectedTime: "22:43",
        minutesUntilArrival: 9,
        guideLabel: "走ったら間に合う",
        guideTone: "run",
      },
      {
        operator: "岡電バス",
        operatorColor: "#0ea5e9",
        routeName: "藤原団地・京山線",
        destination: "藤原団地",
        stopName: "浜本町",
        expectedTime: "22:57",
        minutesUntilArrival: 25,
        guideLabel: "間に合う",
        guideTone: "safe",
      },
    ],
  },
];

export default function DemoPage() {
  return (
    <main className="min-h-screen bg-slate-950 px-3 py-8 text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-384 flex-col gap-6">
        <header className="rounded-3xl border border-white/10 bg-white/10 p-6 shadow-2xl shadow-black/20 backdrop-blur">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">
            Demo Mode
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            操山 バスサイネージ デモ
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-300">
            運行時間外でも見た目を確認できる固定データです。複数バスの位置、遅延、間に合う判定を同時に表示しています。
          </p>
        </header>

        <section className="grid gap-4 2xl:grid-cols-2">
          {demoPanels.map((panel) => (
            <DemoPanelCard key={panel.id} panel={panel} />
          ))}
        </section>
      </div>
    </main>
  );
}

function DemoPanelCard({ panel }: { panel: DemoPanel }) {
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
          <DemoDepartureRow
            key={`${departure.operator}-${departure.expectedTime}-${departure.destination}`}
            departure={departure}
            primary={index === 0}
            panel={panel}
          />
        ))}
      </div>
    </article>
  );
}

function DemoDepartureRow({
  departure,
  primary,
  panel,
}: {
  departure: DemoDeparture;
  primary: boolean;
  panel: DemoPanel;
}) {
  return (
    <div
      className={`min-w-0 rounded-2xl border border-white/10 ${
        primary ? "bg-cyan-400/10 p-4 sm:p-5" : "bg-slate-950/35 p-4"
      }`}
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full px-3 py-1 text-xs font-bold text-white"
              style={{ backgroundColor: departure.operatorColor }}
            >
              {departure.operator}
            </span>
            <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-300">
              {departure.routeName}
            </span>
            <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-medium text-slate-300">
              行き先 {departure.destination}
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <p className={`${primary ? "text-5xl" : "text-3xl"} font-bold text-white`}>
              {departure.expectedTime}
            </p>
            {departure.scheduledTime ? (
              <p className="pb-1 text-sm text-slate-400">
                定刻 {departure.scheduledTime}
              </p>
            ) : null}
          </div>
        </div>

        <div className={`w-full rounded-2xl px-5 py-4 text-right lg:w-56 ${getToneClassName(departure.guideTone)}`}>
          <p className="text-sm font-semibold">{departure.minutesUntilArrival}分後</p>
          <p className="mt-1 text-xl font-bold">{departure.guideLabel}</p>
          {departure.delayLabel ? (
            <p className="mt-3 rounded-full bg-white/60 px-2 py-1 text-xs">
              遅延 {departure.delayLabel}
            </p>
          ) : null}
        </div>
      </div>

      {primary ? <DemoBusPosition panel={panel} /> : null}
    </div>
  );
}

function DemoBusPosition({ panel }: { panel: DemoPanel }) {
  return (
    <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 p-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
            Bus Position
          </p>
          <p className="mt-1 text-sm font-semibold text-white">
            {panel.buses.length}台の接近情報があります
          </p>
        </div>
        <span className="w-fit rounded-full bg-cyan-400/15 px-3 py-1 text-xs font-semibold text-cyan-100">
          BUS {panel.buses.length}台
        </span>
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl bg-black/50 px-3 py-5">
        <div className="relative min-w-[360px]">
          <div className="absolute left-6 right-6 top-9 h-1 bg-slate-500" />
          <ol
            className="relative z-10 grid"
            style={{
              gridTemplateColumns: `repeat(${panel.stops.length}, minmax(0, 1fr))`,
            }}
          >
            {panel.stops.map((stop) => (
              <li
                key={stop.name}
                className="relative flex flex-col items-center gap-2 text-center"
              >
                <div className="h-7" />
                <span
                  className={`h-5 w-5 rounded-full border-2 shadow-lg ${
                    stop.relation === "target"
                      ? "border-cyan-200 bg-cyan-400 shadow-cyan-500/40"
                      : "border-white bg-slate-950"
                  }`}
                />
                <span
                  className={`max-w-24 rounded-md border px-2 py-1 text-[10px] font-bold leading-tight sm:text-xs ${
                    stop.relation === "target"
                      ? "border-cyan-200 bg-cyan-500 text-white"
                      : "border-white/40 bg-black text-white"
                  }`}
                >
                  {stop.name}
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  {stop.relation === "target" ? "当停留所" : "手前"}
                </span>
              </li>
            ))}
          </ol>
          {panel.buses.map((bus, index) => (
            <div
              key={`${bus.positionIndex}-${index}`}
              className="absolute z-20 h-5 w-12 -translate-x-1/2 animate-pulse rounded-sm border border-white/80 shadow-lg shadow-black/50"
              style={{
                backgroundColor: bus.color,
                left: `${(bus.positionIndex / Math.max(panel.stops.length - 1, 1)) * 100}%`,
                top: `${index * 1.6}rem`,
              }}
              aria-label="接近中のバス"
            >
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function getToneClassName(tone: DemoTone): string {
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
