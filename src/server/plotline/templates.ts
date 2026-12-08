/**
 * Story templates. Each one is a small invented place with a time series,
 * a seasonal rhythm, and a clue for every kind of event the generator can
 * apply. `{at}` in a clue is replaced with the label of the event's slot,
 * e.g. "week 15", "Saturday" or "March".
 *
 * Every template supports every event kind, so the generator can shuffle
 * templates across a week without repeats.
 */

export type LabelKind = 'week' | 'weekday' | 'month';
export type Period = 4 | 7 | 12;

/** +1 means the event pushes values up, -1 down. */
export type Direction = 1 | -1;

export type EventClue = { dir: Direction; text: string };

export type StoryTemplate = {
  id: string;
  title: string;
  /** Short unit for the axis, e.g. "visitors". */
  unit: string;
  /** One-line story shown above the chart. */
  story: string;
  period: Period;
  labelKind: LabelKind;
  /** Base level range. */
  level: readonly [number, number];
  /** Trend per step, as a fraction of level. */
  slope: readonly [number, number];
  /** Seasonal amplitude, as a fraction of level. */
  seasonAmp: readonly [number, number];
  /**
   * Seasonal shape, one value per calendar slot (week-of-cycle, Mon..Sun,
   * or Jan..Dec). Normalised by the generator to zero mean and max |1|.
   */
  shape: readonly number[];
  clues: {
    /** Monday: no event. Describes the rhythm. */
    none: string;
    outlier: EventClue;
    holiday: EventClue;
    levelShift: EventClue;
    ramp: EventClue;
    /** factor multiplies the seasonal swing from {at} onwards. */
    seasonChange: { factor: number; text: string };
    /** Sunday: a structural break that is only hinted at, with no timing. */
    hint: EventClue;
  };
};

// Weekday shapes are indexed Mon..Sun. Month shapes Jan..Dec.
const WEEKEND_PEAK = [-0.6, -0.7, -0.5, -0.3, 0.3, 1, 0.8];
const SUMMER_PEAK = [
  -1, -0.8, -0.4, 0.1, 0.5, 0.9, 1, 0.9, 0.4, -0.1, -0.6, -0.9,
];
const WINTER_PEAK = [
  1, 0.8, 0.3, -0.3, -0.7, -1, -1, -0.8, -0.4, 0.1, 0.6, 0.9,
];

export const TEMPLATES: readonly StoryTemplate[] = [
  {
    id: 'gull-rock-cafe',
    title: 'Weekly visitors to the Gull Rock lighthouse café',
    unit: 'visitors',
    story:
      'The tour boat runs on a four-week timetable, and the café lives by it.',
    period: 4,
    labelKind: 'week',
    level: [300, 600],
    slope: [0.005, 0.02],
    seasonAmp: [0.15, 0.3],
    shape: [1, -0.2, -1, 0.3],
    clues: {
      none: 'The boat timetable has not changed all season.',
      outlier: { dir: -1, text: 'A storm is forecast for {at}.' },
      holiday: { dir: 1, text: 'The lighthouse open day falls in {at}.' },
      levelShift: {
        dir: 1,
        text: 'A second tour boat starts running from {at}.',
      },
      ramp: {
        dir: 1,
        text: 'A travel blog featuring the café goes live in {at}.',
      },
      seasonChange: {
        factor: 0.3,
        text: 'From {at}, the boat runs the same trip every week.',
      },
      hint: {
        dir: -1,
        text: 'The tour boat operator is said to be looking for a buyer.',
      },
    },
  },
  {
    id: 'bramblewick-library',
    title: 'Daily loans at Bramblewick Library',
    unit: 'loans',
    story:
      'A small library where Saturdays are story time and Sundays are quiet.',
    period: 7,
    labelKind: 'weekday',
    level: [120, 220],
    slope: [-0.005, 0.01],
    seasonAmp: [0.2, 0.35],
    shape: [-0.2, -0.1, 0.1, -0.1, 0.2, 1, -1],
    clues: {
      none: 'Nothing unusual is on the library calendar this week.',
      outlier: {
        dir: -1,
        text: 'The heating is being repaired on {at}, and the library will open late.',
      },
      holiday: { dir: 1, text: 'A popular author is signing books on {at}.' },
      levelShift: {
        dir: -1,
        text: 'Opening hours are cut to mornings only from {at}.',
      },
      ramp: { dir: 1, text: 'The summer reading challenge launches on {at}.' },
      seasonChange: {
        factor: 0.4,
        text: 'Story time moves to every weekday from {at}.',
      },
      hint: { dir: -1, text: 'The council is reviewing library budgets.' },
    },
  },
  {
    id: 'harbour-mackerel',
    title: 'Mackerel landed daily at Porthkell harbour',
    unit: 'kg',
    story: 'Three small boats, and the fish market shuts on Sundays.',
    period: 7,
    labelKind: 'weekday',
    level: [400, 800],
    slope: [-0.01, 0.01],
    seasonAmp: [0.25, 0.4],
    shape: [0.6, 0.8, 0.7, 0.6, 0.5, -0.4, -1],
    clues: {
      none: 'Calm seas are expected all week.',
      outlier: { dir: -1, text: 'Gale warnings are in place for {at}.' },
      holiday: {
        dir: 1,
        text: 'The harbour fish festival is on {at}, so every boat is going out.',
      },
      levelShift: { dir: 1, text: 'A fourth boat joins the fleet on {at}.' },
      ramp: {
        dir: 1,
        text: 'A big shoal was spotted offshore, heading in from {at}.',
      },
      seasonChange: {
        factor: 1.8,
        text: 'From {at}, the market also closes on Saturdays.',
      },
      hint: { dir: -1, text: 'There is talk of new quotas for the harbour.' },
    },
  },
  {
    id: 'pinecrest-rink',
    title: 'Monthly skaters at Pinecrest ice rink',
    unit: 'skaters',
    story: 'An outdoor rink that is busy in winter and quiet in summer.',
    period: 12,
    labelKind: 'month',
    level: [2000, 4000],
    slope: [0.0, 0.015],
    seasonAmp: [0.3, 0.45],
    shape: WINTER_PEAK,
    clues: {
      none: 'The rink follows its usual winter and summer rhythm.',
      outlier: {
        dir: -1,
        text: 'The ice plant is down for repairs for most of {at}.',
      },
      holiday: {
        dir: 1,
        text: 'The regional skating championship is held in {at}.',
      },
      levelShift: {
        dir: 1,
        text: 'A roof goes over the rink in {at}, so rain no longer stops skating.',
      },
      ramp: { dir: 1, text: 'A skating film is in cinemas from {at}.' },
      seasonChange: {
        factor: 0.4,
        text: 'From {at}, the rink is indoors and climate-controlled.',
      },
      hint: { dir: -1, text: 'A new rink is being built in the next town.' },
    },
  },
  {
    id: 'moss-mortar-compost',
    title: 'Compost bags sold each month at Moss & Mortar garden centre',
    unit: 'bags',
    story: 'Spring is compost season, and winter is very quiet.',
    period: 12,
    labelKind: 'month',
    level: [800, 1500],
    slope: [0.0, 0.02],
    seasonAmp: [0.35, 0.5],
    shape: [-0.9, -0.6, 0.6, 1, 0.8, 0.3, 0, -0.2, 0.1, -0.2, -0.7, -1],
    clues: {
      none: 'This is a normal year in the garden centre.',
      outlier: { dir: -1, text: 'The delivery lorries are on strike in {at}.' },
      holiday: { dir: 1, text: 'A half-price compost sale runs through {at}.' },
      levelShift: {
        dir: -1,
        text: 'A supermarket starts selling cheap compost in {at}.',
      },
      ramp: { dir: 1, text: 'A TV gardening show starts in {at}.' },
      seasonChange: {
        factor: 1.7,
        text: 'From {at}, the centre closes in winter but opens late in spring.',
      },
      hint: {
        dir: 1,
        text: 'The allotment waiting list in town has never been longer.',
      },
    },
  },
  {
    id: 'tumbledown-bikes',
    title: 'Daily rentals at Tumbledown bike hire',
    unit: 'rentals',
    story: 'Bike hire by a canal towpath, which fills up at weekends.',
    period: 7,
    labelKind: 'weekday',
    level: [60, 140],
    slope: [0.0, 0.02],
    seasonAmp: [0.3, 0.45],
    shape: WEEKEND_PEAK,
    clues: {
      none: 'The forecast is dry and mild all week.',
      outlier: { dir: -1, text: 'Heavy rain is forecast for {at}.' },
      holiday: {
        dir: 1,
        text: 'A charity cycle ride passes the shop on {at}.',
      },
      levelShift: { dir: 1, text: 'Ten e-bikes join the fleet on {at}.' },
      ramp: { dir: 1, text: 'School holidays begin on {at}.' },
      seasonChange: {
        factor: 0.4,
        text: 'From {at}, a commuter discount makes weekdays busier.',
      },
      hint: { dir: -1, text: 'Part of the towpath may close for repairs.' },
    },
  },
  {
    id: 'little-hollow-bakery',
    title: 'Sourdough loaves sold daily at Little Hollow bakery',
    unit: 'loaves',
    story:
      'A village bakery that sells out on Saturdays and closes early on Mondays.',
    period: 7,
    labelKind: 'weekday',
    level: [50, 110],
    slope: [-0.005, 0.01],
    seasonAmp: [0.25, 0.4],
    shape: [-1, -0.2, -0.1, 0, 0.4, 1, 0.2],
    clues: {
      none: 'The baker has the usual amount of flour in this week.',
      outlier: { dir: -1, text: 'The oven is being serviced on {at}.' },
      holiday: { dir: 1, text: 'The village fete is on {at}.' },
      levelShift: {
        dir: 1,
        text: 'A café in the next village starts stocking the loaves on {at}.',
      },
      ramp: { dir: 1, text: 'A local paper reviews the bakery on {at}.' },
      seasonChange: {
        factor: 1.7,
        text: 'From {at}, the bakery closes all day on Mondays.',
      },
      hint: { dir: -1, text: 'A supermarket bakery opens nearby soon.' },
    },
  },
  {
    id: 'saltmarsh-observatory',
    title: 'Stargazing tickets sold each month at Saltmarsh observatory',
    unit: 'tickets',
    story: 'Long dark winter nights sell tickets. Short summer nights do not.',
    period: 12,
    labelKind: 'month',
    level: [500, 900],
    slope: [0.0, 0.015],
    seasonAmp: [0.35, 0.5],
    shape: WINTER_PEAK,
    clues: {
      none: 'There are no special sky events this year.',
      outlier: {
        dir: -1,
        text: 'The telescope dome is closed for repairs in {at}.',
      },
      holiday: { dir: 1, text: 'A bright comet should be visible in {at}.' },
      levelShift: { dir: 1, text: 'A bigger telescope is installed in {at}.' },
      ramp: { dir: 1, text: 'A space documentary series starts in {at}.' },
      seasonChange: {
        factor: 0.4,
        text: 'From {at}, there are daytime solar viewing sessions all year.',
      },
      hint: {
        dir: -1,
        text: 'New streetlights are planned for the coast road.',
      },
    },
  },
  {
    id: 'canal-lock',
    title: 'Boats through Fenwick lock each week',
    unit: 'boats',
    story:
      'The boat club races every fourth week, and the lock is busy on race weeks.',
    period: 4,
    labelKind: 'week',
    level: [80, 160],
    slope: [0.0, 0.015],
    seasonAmp: [0.2, 0.35],
    shape: [-0.4, -0.3, -0.3, 1],
    clues: {
      none: 'The race calendar is the same as last season.',
      outlier: {
        dir: -1,
        text: 'The lock is closed for inspection for part of {at}.',
      },
      holiday: { dir: 1, text: 'The canal festival is in {at}.' },
      levelShift: { dir: 1, text: 'A new marina upstream opens in {at}.' },
      ramp: {
        dir: 1,
        text: 'Boat hire companies start their summer fleets in {at}.',
      },
      seasonChange: {
        factor: 0.3,
        text: 'The boat club stops racing from {at}.',
      },
      hint: { dir: -1, text: 'Water levels upstream are dropping.' },
    },
  },
  {
    id: 'allotment-harvest',
    title: 'Vegetables weighed each month at Oakfield allotments',
    unit: 'kg',
    story: 'Forty plots, one shared weighing scale, and a summer glut.',
    period: 12,
    labelKind: 'month',
    level: [300, 600],
    slope: [0.0, 0.015],
    seasonAmp: [0.4, 0.55],
    shape: SUMMER_PEAK,
    clues: {
      none: 'This is an ordinary growing year.',
      outlier: { dir: -1, text: 'A late frost is forecast for {at}.' },
      holiday: {
        dir: 1,
        text: 'The giant marrow competition is weighed in {at}.',
      },
      levelShift: { dir: 1, text: 'Ten new plots open in {at}.' },
      ramp: { dir: 1, text: 'A new polytunnel is finished in {at}.' },
      seasonChange: {
        factor: 0.5,
        text: 'From {at}, the new polytunnels mean that something grows all year.',
      },
      hint: {
        dir: -1,
        text: 'Developers are said to be interested in the allotment land.',
      },
    },
  },
  {
    id: 'night-bus',
    title: 'Daily passengers on the N7 night bus',
    unit: 'passengers',
    story: 'The last bus home, packed on Friday and Saturday nights.',
    period: 7,
    labelKind: 'weekday',
    level: [150, 300],
    slope: [-0.005, 0.01],
    seasonAmp: [0.35, 0.5],
    shape: [-0.6, -0.6, -0.4, -0.1, 0.8, 1, -0.5],
    clues: {
      none: 'There are no events in town this week.',
      outlier: { dir: -1, text: 'Roadworks divert the N7 on {at}.' },
      holiday: { dir: 1, text: 'A big concert finishes at midnight on {at}.' },
      levelShift: { dir: 1, text: 'The N7 runs twice an hour from {at}.' },
      ramp: { dir: 1, text: 'Students return for the new term on {at}.' },
      seasonChange: {
        factor: 0.5,
        text: 'From {at}, late-night trains run at weekends.',
      },
      hint: { dir: -1, text: 'A ride-share company is launching in the city.' },
    },
  },
  {
    id: 'fernhill-pool',
    title: 'Swims each week at Fernhill pool',
    unit: 'swims',
    story: 'School swimming lessons rotate on a four-week block.',
    period: 4,
    labelKind: 'week',
    level: [700, 1200],
    slope: [0.0, 0.015],
    seasonAmp: [0.15, 0.3],
    shape: [1, 0.2, -0.4, -0.8],
    clues: {
      none: 'The lesson rota is unchanged this term.',
      outlier: {
        dir: -1,
        text: 'The pool is drained for cleaning for part of {at}.',
      },
      holiday: { dir: 1, text: 'The town swimming gala is in {at}.' },
      levelShift: { dir: 1, text: 'The new learner pool opens in {at}.' },
      ramp: { dir: 1, text: 'A New Year fitness campaign starts in {at}.' },
      seasonChange: {
        factor: 0.3,
        text: 'From {at}, every school gets a lesson every week.',
      },
      hint: { dir: -1, text: 'The pool boiler is getting old.' },
    },
  },
  {
    id: 'old-mill-cinema',
    title: 'Tickets sold daily at the Old Mill cinema',
    unit: 'tickets',
    story: 'A single-screen cinema with cheap seats on Tuesdays.',
    period: 7,
    labelKind: 'weekday',
    level: [90, 180],
    slope: [-0.005, 0.01],
    seasonAmp: [0.3, 0.45],
    shape: [-0.8, 0.4, -0.6, -0.3, 0.5, 1, 0.2],
    clues: {
      none: 'Holdovers fill the screen this week, with no big releases.',
      outlier: {
        dir: -1,
        text: 'A power cut is planned for the street on {at}.',
      },
      holiday: { dir: 1, text: 'A blockbuster opens on {at}.' },
      levelShift: { dir: 1, text: 'Plush new seats and a bar open on {at}.' },
      ramp: {
        dir: 1,
        text: 'Word of mouth on a surprise hit grows from {at}.',
      },
      seasonChange: {
        factor: 0.4,
        text: 'From {at}, every day is cheap-seat day.',
      },
      hint: { dir: -1, text: 'A multiplex is being built on the ring road.' },
    },
  },
  {
    id: 'corner-launderette',
    title: 'Washes each week at the Bright Spin launderette',
    unit: 'washes',
    story: 'Busiest in the week after payday, every four weeks.',
    period: 4,
    labelKind: 'week',
    level: [250, 450],
    slope: [-0.005, 0.01],
    seasonAmp: [0.15, 0.3],
    shape: [1, 0.3, -0.4, -0.9],
    clues: {
      none: 'Paydays fall on their usual dates.',
      outlier: {
        dir: -1,
        text: 'Half the machines are out of order during {at}.',
      },
      holiday: {
        dir: 1,
        text: 'The student halls laundry room closes for {at}.',
      },
      levelShift: { dir: 1, text: 'Card payments are accepted from {at}.' },
      ramp: { dir: 1, text: 'A new block of flats fills up from {at}.' },
      seasonChange: {
        factor: 0.4,
        text: 'The big local employer switches to weekly pay from {at}.',
      },
      hint: { dir: -1, text: 'Landlords nearby are fitting washing machines.' },
    },
  },
  {
    id: 'hilltop-wind',
    title: 'Electricity from the Hilltop community wind farm each month',
    unit: 'MWh',
    story: 'Six turbines owned by the village, which are windier in winter.',
    period: 12,
    labelKind: 'month',
    level: [900, 1600],
    slope: [-0.005, 0.01],
    seasonAmp: [0.25, 0.4],
    shape: WINTER_PEAK,
    clues: {
      none: 'All six turbines are running normally.',
      outlier: {
        dir: -1,
        text: 'A calm high-pressure spell is forecast for {at}.',
      },
      holiday: { dir: 1, text: 'Storm season peaks in {at}.' },
      levelShift: { dir: 1, text: 'A seventh turbine is switched on in {at}.' },
      ramp: {
        dir: 1,
        text: 'Turbines are upgraded one by one, starting in {at}.',
      },
      seasonChange: {
        factor: 0.5,
        text: 'Solar panels join the site in {at}, smoothing the year out.',
      },
      hint: { dir: -1, text: 'One turbine has been making an odd noise.' },
    },
  },
  {
    id: 'puffin-count',
    title: 'Puffins counted each month on Skerry Isle',
    unit: 'puffins',
    story: 'Puffins arrive in spring to breed and are gone by late summer.',
    period: 12,
    labelKind: 'month',
    level: [400, 800],
    slope: [-0.01, 0.01],
    seasonAmp: [0.45, 0.6],
    shape: [-1, -1, -0.6, 0.4, 1, 1, 0.8, -0.2, -0.9, -1, -1, -1],
    clues: {
      none: 'The breeding season looks normal so far.',
      outlier: { dir: -1, text: 'Fog will make counting hard in {at}.' },
      holiday: { dir: 1, text: 'Volunteers run a big extra count in {at}.' },
      levelShift: {
        dir: 1,
        text: 'The rats were cleared from the island, and the benefit shows from {at}.',
      },
      ramp: {
        dir: 1,
        text: 'New nesting burrows are dug, ready to be used from {at}.',
      },
      seasonChange: {
        factor: 0.6,
        text: 'From {at}, a mild winter keeps some birds near the island.',
      },
      hint: { dir: -1, text: 'Sand eel numbers in the area are falling.' },
    },
  },
  {
    id: 'post-office-parcels',
    title: 'Parcels posted each week at Kettleby post office',
    unit: 'parcels',
    story:
      'Busy in the week a craft market sends its orders, every four weeks.',
    period: 4,
    labelKind: 'week',
    level: [200, 400],
    slope: [0.0, 0.02],
    seasonAmp: [0.15, 0.3],
    shape: [-0.3, 1, -0.2, -0.5],
    clues: {
      none: 'The craft market keeps its usual schedule.',
      outlier: { dir: -1, text: 'Postal workers strike for most of {at}.' },
      holiday: {
        dir: 1,
        text: 'The last posting date before the holidays falls in {at}.',
      },
      levelShift: {
        dir: -1,
        text: 'A parcel locker opens at the station in {at}.',
      },
      ramp: { dir: 1, text: 'A local maker goes viral online in {at}.' },
      seasonChange: {
        factor: 1.8,
        text: 'From {at}, the market sends all orders in one big batch.',
      },
      hint: { dir: 1, text: 'More craft sellers are joining the market.' },
    },
  },
];

export const templateById = (id: string): StoryTemplate | undefined =>
  TEMPLATES.find((t) => t.id === id);
