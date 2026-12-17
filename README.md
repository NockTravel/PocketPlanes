# Pocket Planes: hangar and flight test

TypeScript + Three.js + Vite. Every model is generated in code, so there are no asset files.

    npm install
    npm run dev      # local server
    npm run build    # writes the self-contained index.html at the repo root

`index.html` at the root is the built page that GitHub Pages serves. It also runs offline. Don't edit it by hand: change the source in `app/` and build.

## How the planes fit together

There is one body, in three stages: Warbird, Jet age, Modern. Cockpit, wing and tail positions belong to the body, so swapping an engine never changes the fuselage. Only the nose and tail ends adapt.

Every engine, wing and weapon fits every body. Poor matches are allowed and cost you something instead.

### Drawbacks (`app/src/systems.ts`)

| Risk | Comes from | Eased by |
| --- | --- | --- |
| Overheating | Hot engines in an early body | Stronger body, cheek intakes, lower stage |
| Wing overload | Bombs, tanks and total weight | Bigger wing, stronger body, less load |
| Shaking apart | More speed than the wing or body can take | Swept or delta-type wings |
| Starved engine | Small intake, big or twin engines | Cheek intakes, one engine |
| Bad balance | Engine, seat, radar, canards, tail | Move the seat, flight computer |
| Short of electricity | Big radar, jammer, turret on a prop or ramjet | Jet engine, less kit |
| Running dry | Afterburning engines in a small body | Drop tanks, bigger body, supercruise |
| Underpowered, or too heavy to take off | Too much weight | Higher stage, second engine, less load |

### Locks (`app/src/rules.ts`)

| Upgrade | Needs |
| --- | --- |
| Vectoring | Engine in the tail |
| Stealth | Modern body, jet inside the tail, single fuselage |
| Supercruise | Afterburner or better, and swept or delta-type wings |
| Fin-only tail | Delta, cropped delta, diamond or lambda wing |
| Tailless | Diamond or lambda wing, and a flight computer. Shortens the body and runs the wing back to the nozzles |
| Belly strakes | Any tail |
| Radar-guided missiles | A radar |
| Long-range missiles | Flat-plate radar or better |
| Laser-guided bombs | Second seat, flight computer or twin fuselage |

In the hangar a locked part fits whatever it needs when you pick it. In the game, call `missing(spec, key, value)` to see what is still needed and block it.

### One engine or two

| | One | Two |
| --- | --- | --- |
| Prop | Nose, tail pusher | On the wings, twin fuselage, push and pull |
| Jet | Tail | Side by side, stacked, under the wings, upper pods, twin fuselage |

`twinLayout()` picks the default from the body and engine.

## Flight test

**Fly it** puts the plane you built on a runway with a target range past the far end. Start from a take-off, in the air, or on a landing approach.

| | Phone | Keyboard |
| --- | --- | --- |
| Stick | Left thumb, centred wherever it lands | Arrows, or drag with the mouse |
| Throttle | Slider on the right, stays where you leave it | W and S |
| Guns | Hold Guns | Space |
| Missiles, bombs, rockets, tanks | Tap the round button, Swap to change | F, Q to change |
| Wheels | Gear up, Gear down | G |
| Pause, invert the stick, leave | Top right | Esc |

Part stick holds a bank angle and the plane keeps its height in the turn. Full stick keeps rolling. Let go and it levels, or with the wheels down it holds the approach path.

| File | Does |
| --- | --- |
| `sim.ts` | Flight model. Takes its numbers from the hangar report, so heat, wing overload, top speed, fuel and balance all carry over. Dropping stores calls `retune()`, so the plane gets lighter and faster |
| `flight.ts` | Targets, weapons, effects and chase camera |
| `land.ts` | Terrain, sea, airfield and trees. `height()` in code and in the shader must stay the same formula |
| `cockpit.ts` | Thumb controls, keyboard, head-up display, pause and crash card |
| `rig.ts` | Moves the plane's parts, shared by the hangar and flight |

## Using the planes in the game

    import { Kit } from './materials';
    import { buildModular } from './modular';     // combat and aerobatic
    import { buildDelivery } from './delivery';   // delivery
    import { analyse } from './systems';

    const kit = new Kit(isMobile, anisotropy);    // once
    const plane = buildModular(spec, kit);
    scene.add(plane.group);
    const report = analyse(spec, plane.stores, plane.wingKg);   // speed, heat, g limit, warnings

A built plane hands back the parts the flight code needs to move: `controls`, `props`, `flames`, `nozzles`, `swing`, `gear` and `bay`, each with its pivot and axis. Nose points to +Z, up is +Y, units are metres.

`rack` lists every store as a separate piece that can be released, and `muzzles` is where the guns fire from.

All performance numbers are first-guess game values and are not tuned yet.
