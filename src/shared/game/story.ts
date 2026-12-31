import type { BodyId } from "../bodies.ts";

export interface Rival {
  id: string;
  name: string;
  short: string;
  body: BodyId;
  colour: string;
  car: string;
  nature: string;
  tune: number;
  circuit: string;
  laps: number;
  night: boolean;
  rep: number;
  stake: number;
  /** Where this person can be found on the map. */
  spot: [number, number];
  who: string;
  hello: string;
  won: string;
  lost: string;
  /** The other way to earn the page. */
  want: { kind: "jobs"; count: number; text: string } | { kind: "part"; slot: string; least: number; text: string } | { kind: "body"; body: BodyId; text: string } | { kind: "money"; sum: number; text: string } | { kind: "clean"; count: number; text: string };
  thanks: string;
  page: string;
}

export const RIVALS: Rival[] = [
  {
    id: "nell", name: "Nell Hargreave", short: "Nell", body: "drover", colour: "#2f5d8a", car: "Dogfish", nature: "careful", tune: 0.35, circuit: "quarry", laps: 2, night: false, rep: 6, stake: 150, spot: [250, -560],
    who: "Fishes before dawn, drives a pickup that has been in the sea twice. Says little. Means it.",
    hello: "So you are Tobias's. You have his hands. He built my Dogfish out of two dead ones. If you want what I have, beat me round the quarry, or make yourself useful round here.",
    won: "Fair. You did not lean on me once. Here, this belongs with the rest of his book.",
    lost: "You brake like somebody is watching. Come back when nobody is.",
    want: { kind: "jobs", count: 4, text: "Do four driving jobs for people in town. I will hear about it." },
    thanks: "Old Marsh says you brought her pickup home without a scratch. That is worth more than a race. Here.",
    page: "14 November. Wind from the west. S. came again about the garage. He says one race settles it: my keys against his Kestrel. I told him I do not bet what other people need. Then he told me what he knows about Rafe's father and the money. So I will race.",
  },
  {
    id: "ivo", name: "Ivo Castellan", short: "Ivo", body: "minnow", colour: "#e0b021", car: "Wasp", nature: "dirty", tune: 0.95, circuit: "harbour", laps: 2, night: false, rep: 12, stake: 300, spot: [120, -500],
    who: "Nineteen, plasters ceilings by day. The Wasp has more engine than sense, and so has Ivo.",
    hello: "Ha! The garage has a new face. My Wasp ate your uncle's old customers for lunch. Harbour, two laps. If you win I give you his boring paper. If I win you say it out loud: Wasp.",
    won: "You... all right. All RIGHT. Nobody saw that. Take the paper. Teach me that line by the ice house?",
    lost: "Say it! Say Wasp! Louder!",
    want: { kind: "part", slot: "turbo", least: 70, text: "Bring me a turbo in good health, and we never have to embarrass you." },
    thanks: "It WHISTLES. Listen! Take the paper, take two papers, I only have one. Here.",
    page: "16 November. The brakes felt long today. I bled them twice. Young Castellan's father was here last night, looking at the Wren with a torch, he said he wanted to see the welds. I like the man. I did not ask him why his hands were wet.",
  },
  {
    id: "maud", name: "Dr Maud Ferris", short: "Maud", body: "corrin", colour: "#5a2340", car: "Night Call", nature: "steady", tune: 0.6, circuit: "beacon", laps: 1, night: false, rep: 22, stake: 500, spot: [40, -300],
    who: "The town doctor. Has driven to every birth on the island, usually in time.",
    hello: "I delivered half this town and buried some of it. I know why your uncle stopped racing. I promised him silence. Beat me up the Beacon and I will call the promise a bet that I lost.",
    won: "Very smooth. He used to take the third hairpin just like that. The page, then. Read it sitting down.",
    lost: "Your pulse is too high. Drink water. Try again.",
    want: { kind: "clean", count: 3, text: "Show me three races without touching anybody. I have enough patients." },
    thanks: "Three races and not one bruise in my waiting room. He would have liked you. Take it.",
    page: "Dr F. writes this for him, his hand is broken. 17 November, 23:40. He was ahead at the sea wall. A boy stood in the road, with a lamp. The pedal went to the floor. He chose the wall. The boy is not hurt. T. asks that nobody ever tells the boy that the brakes were cut. I said that I would not.",
  },
  {
    id: "rafe", name: "Rafe Okoro", short: "Rafe", body: "minnow", colour: "#e9e8e2", car: "Chalk", nature: "nervous", tune: 1.0, circuit: "quarry", laps: 3, night: true, rep: 34, stake: 700, spot: [-520, 380],
    who: "Runs the quarry crane. The fastest hands on the island, and they shake before every start.",
    hello: "I do not like the dark. I will race you in it anyway, that is the point of it. Your uncle gave me my first car. I never understood why he was always so kind to me.",
    won: "I saw your lamps and thought... never mind. You drive like him. Take the page. I could never read the end of it, it is torn.",
    lost: "I won? I won. I need to sit down.",
    want: { kind: "body", body: "minnow", text: "My sister starts work in spring. Sell her a good Minnow, not a pretty one." },
    thanks: "She drove it round the pit six times and cried. Please have this. It was his.",
    page: "The Wren goes behind the locked door and stays there. If Rafe ever asks why I gave him a car, say I had one too many. He was eleven. He only wanted to see the race. Somebody told him to stand there, with a lamp, 'to help the drivers'. Somebody.",
  },
  {
    id: "silas", name: "Silas Crane", short: "Silas", body: "kestrel", colour: "#16181a", car: "Magpie", nature: "master", tune: 0.9, circuit: "tour", laps: 1, night: true, rep: 48, stake: 1500, spot: [360, -500],
    who: "Owns the auction house. Always polite. Always there first when somebody needs money.",
    hello: "My dear friend, everybody speaks so well of you. I was very fond of Tobias. That old paper? A keepsake. Shall we say one lap of the coast, by night? He would have enjoyed that.",
    won: "How unexpected. No, no, a bet is a bet. You will find it dull. Old men's accounts.",
    lost: "Such a pity. Do come to the auction on Friday. I will keep something small for you.",
    want: { kind: "money", sum: 9000, text: "Or simply buy it. 9,000. Everything has its price, that is the beauty of it." },
    thanks: "A pleasure, as always. Mind the ink, it comes off on the fingers.",
    page: "Received from S. Crane to V. Castellan: 400, for 'work on brakes'. Received from S. Crane to a boy: one lamp, one coin. Kept by T. Wren, who found both in the pocket of a coat that S. forgot in the garage. 'I have it in writing and I will not use it. The boy would learn what he was used for. The key is where the light leaks in.'",
  },
];
export const rivalOf = (id: string) => RIVALS.find((r) => r.id === id);

/** Short scenes. Each is shown once and can be skipped. */
export const TALKS: Record<string, { by: string; text: string[] }> = {
  welcome: { by: "Uncle Tobias, on the back of an invoice", text: ["If you read this, the garage is yours. The roof leaks above the second bay. Put the bucket back when you have emptied it.", "There is a Minnow inside. Bad skin, good heart. Start with that one.", "Every car has a log book. Write down what you do to it, also the things you are not proud of. That is the only rule I have."] },
  sold1: { by: "Mrs Marsh, next door", text: ["You sold it with the book? Good. He always did that too.", "Silas Crane down at the auction never does. He says they get lost."] },
  nell: { by: "Nell Hargreave", text: ["There is a page missing in your uncle's book, is there? Five, I think. Five of us were there that night, in one way or another.", "I have one. Come and find me at the quay when you have made a name for yourself."] },
  door: { by: "Your own note", text: ["The key is where the light leaks in. The leak. You climb the ladder and feel along the beam above the bucket.", "It is there, wrapped in a rag. The back room door opens with some persuasion.", "Under the sheet: a low coupe that nobody ever sold. The front is folded like paper. On the dashboard, by hand: WREN."] },
  wren: { by: "Dr Maud Ferris", text: ["You put it back together. All of it.", "So. Now it is yours, and so is what you know. Rafe thinks he had a kind uncle by accident. Silas still smiles at everybody.", "Nobody will tell you what is right. I only fix bones."] },
  finish: { by: "Your own note", text: ["Silas lost the coast road by night, in front of everybody, to a car he had broken.", "You put the two receipts on the bar and said nothing. By morning the auction house had a new sign, and Mrs Marsh was painting it.", "Rafe read them too. He was quiet for a week. Then he came to ask whether the garage needs a second pair of hands."] },
  give: { by: "Rafe Okoro", text: ["Mine? No. Why?", "You told him. All of it, slowly, with the kettle on. He was quiet for a long time.", "Then he started the engine, and his hands did not shake."] },
  sell: { by: "Silas Crane", text: ["Forty thousand, and we never speak about the past. How sensible you are.", "The money is real. The garage has never looked better.", "Now and then the Wren goes by at night, too fast, with somebody else inside. You always hear it first."] },
};

/** Things that turn up while a car is taken apart. They tell the story sideways. */
export const FINDS: { id: string; name: string; text: string }[] = [
  { id: "ticket", name: "A ferry ticket", text: "One way, 18 November 1987. Never used. On the back: 'I can not leave the boy like this. T.'" },
  { id: "photo", name: "A photograph", text: "Five cars in front of the garage. Five people laughing. A sixth has been cut out, very neatly." },
  { id: "tape", name: "A cassette", text: "'...and Wren is coming past the lighthouse, he is AHEAD, he... there is somebody in the road...' Then only rain." },
  { id: "coin", name: "A silver coin", text: "Worn smooth. Somebody scratched into it: 'for holding the lamp'." },
  { id: "receipt", name: "Half a receipt", text: "Crane & Co, Auctioneers. 'To V. C., for work on br...' The rest is torn off." },
  { id: "button", name: "A coat button", text: "Black horn, very fine. Nobody in this town wears a coat like that. One does." },
  { id: "ribbon", name: "A winner's ribbon", text: "Beacon Hill 1986, first place, T. Wren. It was used to tie up a fuel pipe." },
  { id: "list", name: "A shopping list", text: "Milk. Brake fluid. Brake fluid again?? Bread. Ask V. about the torch." },
  { id: "drawing", name: "A child's drawing", text: "A low blue car with wings. 'For Mister Ren from Rafe, age 11.'" },
  { id: "letter", name: "A letter from the mainland", text: "'Tobias, come and live here, the sea is the same.' He never answered. He kept it, though." },
];
