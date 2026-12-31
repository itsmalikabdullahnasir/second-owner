import type { Surface } from "../vehicle.ts";

/** The map of Saltmarrow. x runs west, z runs north, in metres. Everything on it is written down here. */
export const SIZE = 2048;
export type P = [number, number];

export interface RoadPlan {
  id: string;
  name: string;
  half: number;
  surface: Surface;
  closed?: boolean;
  /** Metres over which hills along the road are smoothed. */
  soft: number;
  marks: "centre" | "edges" | "runway" | "none";
  points: P[];
}

/** Earlier roads decide the height where two of them meet. */
export const ROADS: RoadPlan[] = [
  { id: "ring", name: "Coast Road", half: 4.2, surface: "asphalt", closed: true, soft: 45, marks: "centre", points: [[60, -545], [-120, -548], [-300, -535], [-430, -498], [-600, -515], [-800, -500], [-925, -385], [-955, -160], [-930, 90], [-880, 250], [-760, 330], [-560, 300], [-380, 330], [-220, 430], [-60, 520], [120, 560], [300, 610], [470, 700], [650, 725], [800, 645], [895, 480], [905, 260], [840, 70], [765, -120], [690, -300], [560, -425], [400, -490], [230, -540]] },
  { id: "runway", name: "Fenwick Airfield runway", half: 18, surface: "concrete", soft: 200, marks: "runway", points: [[-850, -310], [-700, -170], [-550, -30], [-400, 110]] },
  { id: "taxi", name: "Taxiway", half: 8, surface: "concrete", soft: 120, marks: "edges", points: [[-835, -296], [-812, -345], [-760, -395], [-660, -410], [-560, -385], [-500, -320], [-520, -250], [-480, -190], [-400, -180], [-345, -110], [-340, 0], [-365, 80], [-415, 96]] },
  { id: "high", name: "High Street", half: 3.8, surface: "cobbles", soft: 40, marks: "none", points: [[230, -540], [226, -420], [215, -300], [200, -180]] },
  { id: "north", name: "Fenwick Road", half: 3.8, surface: "asphalt", soft: 45, marks: "centre", points: [[200, -180], [165, -60], [115, 80], [50, 240], [10, 390], [-60, 520]] },
  { id: "chandler", name: "Chandler Row", half: 3.4, surface: "cobbles", soft: 40, marks: "none", points: [[60, -545], [56, -430], [50, -300], [60, -200], [120, -170], [200, -180]] },
  { id: "net", name: "Net Lane", half: 3.4, surface: "cobbles", soft: 40, marks: "none", points: [[-130, -548], [-127, -430], [-112, -305], [-30, -296], [50, -300], [215, -300], [290, -240], [300, -120]] },
  { id: "market", name: "Market Street", half: 3.6, surface: "cobbles", soft: 40, marks: "none", points: [[-127, -430], [56, -430], [226, -420], [350, -405], [400, -490]] },
  { id: "foot", name: "Beacon Foot", half: 3.8, surface: "asphalt", soft: 45, marks: "centre", points: [[765, -120], [640, -165], [520, -160], [410, -130], [300, -120], [200, -180]] },
  { id: "beacon", name: "Beacon Hill", half: 3.6, surface: "asphalt", soft: 80, marks: "centre", points: [[410, -130], [372, -40], [420, 50], [470, 110], [430, 185], [455, 265], [560, 270], [655, 235], [735, 275], [722, 360], [630, 375], [535, 380], [490, 440], [555, 495], [665, 480], [745, 520], [715, 595], [610, 600], [520, 610], [470, 700]] },
  { id: "quarry", name: "Quarry loop", half: 4.4, surface: "gravel", closed: true, soft: 22, marks: "none", points: [[-560, 400], [-470, 450], [-425, 560], [-465, 690], [-590, 770], [-735, 745], [-815, 630], [-775, 510], [-665, 425]] },
  { id: "pit", name: "Pit road", half: 4.2, surface: "gravel", soft: 20, marks: "none", points: [[-560, 300], [-562, 400], [-545, 470], [-520, 540], [-545, 625], [-625, 660], [-695, 620], [-690, 560], [-640, 545]] },
  { id: "link", name: "Airfield gate", half: 3.6, surface: "asphalt", soft: 30, marks: "none", points: [[-430, -498], [-450, -440], [-500, -385], [-530, -355]] },
  { id: "farm", name: "Farm track", half: 2.4, surface: "gravel", soft: 20, marks: "none", points: [[115, 80], [-20, 110], [-130, 60], [-210, 110], [-230, 220], [-220, 430]] },
  { id: "shore", name: "Shore track", half: 2.4, surface: "sand", soft: 20, marks: "none", points: [[560, -425], [620, -520], [740, -500], [800, -380], [765, -250], [690, -300]] },
];

export interface AreaPlan {
  id: string;
  surface: Surface;
  /** Fixed height, or the mean of the land. */
  level?: number;
  /** Follows the land instead of pressing it flat. */
  drape?: boolean;
  outline: P[];
}

export const AREAS: AreaPlan[] = [
  { id: "town", surface: "concrete", drape: true, outline: [[-150, -545], [245, -545], [330, -520], [360, -410], [330, -330], [318, -200], [215, -160], [45, -175], [15, -270], [-130, -280], [-150, -400]] },
  { id: "quay", surface: "concrete", level: 2.4, outline: [[330, -606], [330, -546], [-255, -553], [-255, -606]] },
  { id: "docks", surface: "concrete", level: 2.4, outline: [[575, -622], [575, -492], [430, -506], [326, -530], [326, -622]] },
  { id: "garage", surface: "concrete", outline: [[42, -541], [-42, -541], [-42, -497], [42, -497]] },
  { id: "square", surface: "cobbles", outline: [[215, -414], [215, -352], [150, -352], [150, -417]] },
  { id: "apron", surface: "concrete", outline: [[-400, -250], [-340, -215], [-352, -120], [-420, -150], [-470, -200]] },
  { id: "pitfloor", surface: "gravel", outline: [[-540, 520], [-545, 640], [-625, 680], [-710, 640], [-712, 545], [-640, 505]] },
];

/** One stretch of a race: along a road from one point to another. */
export type Leg = [road: string, from: P, to: P, direction: 1 | -1];

export interface CircuitPlan {
  id: string;
  name: string;
  place: string;
  kind: "street" | "road" | "gravel" | "airfield";
  laps: number;
  legs: Leg[];
  line: string;
}

export const CIRCUITS: CircuitPlan[] = [
  { id: "harbour", name: "Harbour Loop", place: "Old town", kind: "street", laps: 3, line: "Cobbles, walls and one long quay.", legs: [["ring", [230, -540], [-130, -548], 1], ["net", [-130, -548], [215, -300], 1], ["high", [215, -300], [230, -540], -1]] },
  { id: "beacon", name: "Beacon Hill", place: "Hill road", kind: "road", laps: 2, line: "Down the coast side, up the hairpins.", legs: [["ring", [470, 700], [765, -120], 1], ["foot", [765, -120], [410, -130], 1], ["beacon", [410, -130], [470, 700], 1]] },
  { id: "fenwick", name: "Fenwick Airfield", place: "Closed airfield", kind: "airfield", laps: 3, line: "Wide concrete. Speed, then courage.", legs: [["runway", [-850, -310], [-400, 110], 1], ["taxi", [-415, 96], [-835, -296], -1]] },
  { id: "quarry", name: "Quarry Rally", place: "Quarry", kind: "gravel", laps: 3, line: "Loose stones round the edge of a hole.", legs: [["quarry", [-560, 400], [-560, 400], 1]] },
  { id: "tour", name: "Saltmarrow Tour", place: "The whole coast", kind: "road", laps: 1, line: "Once round everything you know.", legs: [["ring", [60, -545], [60, -545], 1]] },
];

/** Drift grounds and the drag strip. */
export const DRIFTS = [
  { id: "docks", name: "Container Yard", points: [[345, -585], [410, -606], [500, -606], [555, -585], [550, -535], [490, -522], [440, -545], [385, -550], [350, -560]] as P[], half: 9 },
  { id: "pit", name: "The Pit", points: [[-560, 545], [-565, 625], [-625, 655], [-690, 620], [-690, 560], [-640, 530]] as P[], half: 11 },
];
export const DRAG = { from: [-838, -299] as P, to: [-400, 110] as P, length: 402 };

export const PLACES = {
  garage: { x: 0, z: -520, heading: Math.PI },
  spawn: { x: 6, z: -538, heading: Math.PI / 2 },
  test: { from: [30, -546] as P, to: [-420, -500] as P },
};

/** Low ground stays low: coast, harbour, hills. The land before anybody built roads. */
export const SEA = 0;
