# Second Owner: design

**One idea:** every car has had a life, and the paper log book proves it.
**Feeling:** patient and proud in the garage, tense and fast on the road.

## The world
Harbour town of **Saltmarrow**, some time around 1994. Rain, gulls, sodium lamps, tin roofs. The garage is **Quay Road Motors**, left to you by your uncle Tobias Wren.

**The town** is bright so that a grey day has something to hold on to: tarred black net lofts and painted fronts in sea blue, ochre, brick red and green, white window frames, flower boxes, striped market stalls, strings of flags. Shop signs carry only invented names and are painted by the page itself. Landmarks to steer by: the church, the lighthouse, the ship at the quay. At night the lamps and some windows are lit. Small things are only drawn near the car (DECISIONS 25).

## Cars (all invented)
| Body | Maker and name | Years | Character |
|---|---|---|---|
| Small hatchback | **Pell Minnow** | 1984–1992 | Light, front-driven, forgiving, cheap |
| Classic coupe | **Aldous Corrin 2.4** | 1967–1974 | Long bonnet, rear-driven, slides gently |
| Pickup | **Harrow Drover** | 1978–1989 | Heavy, high, torque, empty bed makes the rear light |
| Low sports car | **Vesper Kestrel** | 1988–1995 | Engine behind the seats, sharp, bites if you lift |
| Rally hatchback | **Tarn Stoat Turbo** | 1985–1990 | Four driven wheels, turbo that wakes up late, strong on gravel |
| Muscle coupe | **Colter Brawler 5.7** | 1969–1974 | Eight cylinders, more push than grip, heavy nose |
| Racing coupe for the road | **Varga Rook R** | 1990–1992 | The car everybody talks about: wide, winged, high-revving, rear-driven |

The Rook waits in a shed on the docks for whoever has 20 stars. The other two can be found under a sheet, bought at auction, or for sale in the paper.

## The open road
- **Skill chains:** sliding, flying, driving close past somebody, going flat out, turning right round. Different tricks one after the other multiply the points; a hard knock breaks the chain, 3 seconds of rest bank it. Points become **talents** (eight of them).
- **Stars:** 5 speed cameras, 5 drift bends, 5 ramps and 3 fast stretches, one to three stars each. A star pays once.
- **Turn back time:** hold the key and the last seconds run backwards, car, damage and chain together.
- **People** walk the pavements, stand in the square, and stay at home when it rains.

## Interface
Everything on screen is a thing that could lie on a workbench in 1994.
- **Paper:** log book pages, invoices, auction sheets, race slips. Warm off-white, faint blue rules, red margin line.
- **Handwriting** for people (customers, uncle, notes). **Typewriter** for forms. **Enamel sign capitals** for places. Numbers always in the typewriter face, so they line up.
- **Rubber stamps** for results: SOLD, PASSED, WRITTEN OFF, PAID. Slightly turned, uneven ink. A stamp always contains the word, so colour is never the only sign.
- **Masking tape labels** for buttons in the garage, stuck on the thing they act on.
- **Tool drawer** at the bottom for tools and parts. **Dials** for engine, fuel, heat.
- No neon, no glass panels, no gradients, no floating cards with round corners.

| Token | Value | Used for |
|---|---|---|
| paper | `#efe6d2` | pages |
| paper-shade | `#ddd0b4` | page edges, tape |
| ink | `#22262b` | text, 12:1 on paper |
| rule-blue | `#9db4c4` | ruled lines |
| stamp-red | `#a3271f` | stamps, danger, 6:1 on paper |
| enamel-green | `#1f4d3f` | signs, main action |
| enamel-cream | `#f4ecd8` | sign lettering |
| tape | `#e2cf9c` | labels |
| steel | `#3a4046` | drawers, tools |

Motion: paper slides and settles in 180 ms, stamps drop in 120 ms with a small shake. With reduced motion everything appears at once.

## The look
Close to real, and calm. Overcast sea light outside, warm tungsten and cold tubes inside. Bodywork carries the picture: clear coat, flakes, dust, rust, all from masks that the player's hands change.

## The loop
find or win a wreck → restore → build and tune → test drive → race or sell → grow → find something rarer.
