# Pocket Planes: hangar and flight test

TypeScript + Three.js + Vite. Every model is generated in code, so there are no asset files.

    npm install
    npm run dev      # local server
    npm run build    # writes the self-contained index.html at the repo root

The first screen offers **Campaign** (career on: credits, the tech tree and the war), **Missions** (any mission in any plane, everything unlocked) and **Sandbox** (straight to the hangar, everything unlocked). The Menu button in the hangar brings it back, and a link with a plane in it skips it.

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
| Super-manoeuvring | Vectoring engine and a flight computer. Pull right back below about 380 kt and the nose swings round on the nozzles |
| Low-level kit | Any radar. Hugs the ground about 100 ft up when you let go of the stick below 1,300 ft, and is harder to see there |
| Anti-radar missiles | A second seat or a flight computer |
| Anti-ship missiles | Any radar |
| Supercruise | Afterburner or better, and swept or delta-type wings |
| Fin-only tail | Delta, cropped delta, diamond or lambda wing |
| Tailless | Diamond or lambda wing, and a flight computer. Shortens the body and runs the wing back to the nozzles |
| Belly strakes | Any tail |
| Radar missiles | A radar |
| Long-range missiles | Flat-plate radar or better |
| Laser bombs | A targeting pod. One goes on a free pylon when you fit them |
| AI wingmen | A flight computer or second seat |
| Vertical take-off | One jet, or two side by side, inside the tail, forward seat, no dorsal or shoulder intakes. Not a ramjet |

In the hangar a locked part fits whatever it needs when you pick it. In the game, call `missing(spec, key, value)` to see what is still needed and block it.

### Body proportions

`tier()` in `modular.ts` lays out each body. A prop in the nose gets its own short layout on the Jet age and Modern bodies, with the pilot right behind the engine and a low wing. Early jets are short and deep. Prop planes also weigh less than a jet on the same body.

### Shapes added for the key planes

| Option | Choices | Made for |
| --- | --- | --- |
| Wings | Elliptical, Square-tipped, Straked | Wagtail, Waler, Death Adder |
| Tail fins | Half-way tail (tailplane part-way up the fin) | Quoll |
| Canopy | Bubble, Framed, Raised spine | Waler, Wagtail, Barramundi |
| Radiator (inline prop in the nose) | Nose, belly, wings | Waler has the belly, Wagtail the wings |
| Engine layout | Set apart: two ducts with a tunnel between them | Goanna, Perentie |
| Nose intake on early jets | No radar: open with a splitter. Ranging radar: a radar lip | Quoll, Kookaburra |

A preset marked `classic` keeps its own engine stage when Max level is on, so it still looks like itself.

Twin fins sit out on tail booms unless the engines are side by side. On warbirds they go on the ends of the tailplane. Swing wings pivot where both leading edges touch the same circle (`hinge()`), so they line up at every angle. A twin fuselage has one bubble, or one on each body with a RIO.

Swing wings turn from 17° to 72° (`SWING` in `geo.ts`), like the F-111 and MiG-23. On jet and modern bodies with a low tailplane (single, twin or canted fins), the tailplane is shaped after the F-111, F-14 and MiG-23. It is a big all-moving surface whose leading edge runs parallel to the wing's trailing edge at full sweep, just behind it, so wing and tail read as one arrowhead. Its root reaches forward under the glove to get there. The trailing edge is nearly straight across, a touch behind the nozzles, with square tips (`swTE` and `spTE` in `modular.ts`). T-tails, cross tails, V-tails and warbirds keep their usual tailplane.

**Stealth swing wing.** Stealth on a swing wing gives it stealth shoulders: one straight edge runs from the nose chine out to the glove tip, in line with the panel when it is swept. The glove's trailing edge is cut forward, and the panel loses its dog-tooth and gets a square-cut tip. It is still easier to see than a fixed stealth wing, because the pivots and gaps never fully hide: +5 to the radar signature swept, +16 spread. The flight model follows the wing as it moves, so a stealth swing-wing plane is noticed from further off while its wings are forward.

Engines set apart leave a tunnel between them with two hardpoints in a row, front and back, like the F-14's Phoenix pallets.

**Side-by-side seats.** With a RIO or WSO on a jet or modern body, the two can sit side by side under one wide canopy with a frame down the middle, like the F-111 and Su-34. The pilot sits on the left. The nose is broader and flatter. It is about 3% slower, rolls 5% slower, weighs a little more and shows up slightly more on radar. Your RIO also spots things behind you only out to 4,200 m instead of 5,000 m. It's on the Crew tab, and in a career it's a 250-credit tech after the second seat.

**Double delta.** A sharply swept inner wing runs out to a kink, then a gentler delta, as on the Draken and F-16XL. It has a little more area and strength than a plain delta, and rolls a bit slower. It counts as a delta for the tailless tail.

**Canards** sit just ahead of the wing's leading edge and a little above it, and their trailing edge clears it all the way out. They never go further forward than just behind the cockpit. Where a long root extension or chine reaches past that, they sit on it, as on the Su-33 and J-20, and the wing keeps its shape. Their root follows the skin at their height, so they meet faceted stealth bodies as well as round ones. On a twin fuselage each body keeps only its outer canard and its outer V-tail fin.

The tail skin wraps the nozzles exactly, and between a side-by-side pair it closes down to an edge. Stealth builds end in teeth round the nozzles. Weapons bay doors stay shut in the hangar except on the Weapons tab, or with View > Doors.

### Tails (`tails.ts`)

| Tail | Flies like |
| --- | --- |
| Single | Even. A small wag after a hard roll |
| T-tail | Quick nose, a little faster. A deep stall: past it the nose won't come down until you have speed back |
| Half-way | Sharp at high speed, holds speed in a turn, lets go sooner near the stall |
| Twin | Steady, quick into a turn, good grip when slow. More drag |
| Canted twin | Best grip when slow and pulling hard, less to see on radar. More drag |
| V-tail | Faster and stealthier, lazier to pull, sways for a few seconds after a roll |
| Fin only | Fastest roll, fast, but loses the most speed in a turn and has hardly any flaps |
| Tailless | Least drag, hardest to see. Slow to swing round, sways without a computer, long runway |

Belly strakes steady any of them, canards sharpen the nose, and a flight computer calms the sway.

### Intakes

Only matter with a jet inside the tail.

| | Ducts | Air | Radar | Catch |
| --- | --- | --- | --- | --- |
| Nose | 1 | 0.98 | Worst | |
| Chin | 1 | 1.12 | Poor | |
| Cheeks | 2 | 1.45 | Fair | Heavier, 10% less fuel |
| Dorsal | 1 | 0.98 | Best | Loses up to 45% of thrust in a hard pull |
| Shoulders | 2 | 1.4 | Best | Heavier, 10% less fuel, loses up to 25% in a hard pull |

### Hardpoints (`app/src/points.ts`)

The Weapons page turns the plane head-on with its pylons numbered underneath. Pick a pylon, then tap a weapon: each tap hangs one more, then goes back to none. `spots` on a built plane says where every point is, and `icons.ts` holds the weapon pictures.

Each point has a weight limit in kg. That decides what fits and how many. Every point is loaded on its own: `w1L` is the left inner wing, and plain `w1` in a preset fills both sides. A plane carries one jammer and one targeting pod at most. A lopsided load rolls slower away from the heavy side and pulls towards it under full control. A spec's `pts` says what hangs where, for example `{ belly: ['tank', 1], w1: ['iron', 3] }`.

| | Under the body | Wings | Inside |
| --- | --- | --- | --- |
| Warbird | One heavy | Light | |
| Twin fuselage | Heavy between the bodies, and under each | By body | |
| Jet age, Modern | One heavy | Inner, middle, outer, tips | |
| Stealth | | Same, but hanging anything outside gives you away | Two large bays, two small |
| Engines set apart | Two in a row in the tunnel, and one under each engine | By body | |
| Chin, cheek or shoulder intake (jets) | Plus a pod station on each side of the intake trunk, for an aim pod, jammer or camera only (F-16, F/A-18) | | |

**How much it carries.** Three to a rack only on the strongest points (1,400 kg and up), two on the middling ones, one elsewhere. The outermost of three wing rows is a light rail for missiles only: pods need a proper pylon. Point limits grow 10% with two engines and run from 92% at stage 1 to 100% at stage 3. The plane's total also grows 20% with two engines.

**Drop tanks** need plumbing. They hang only on the belly, the tunnel, the engine stations, and the innermost wing pylons. A swing wing with its engines set apart keeps them between and under the engines, as on the F-14 and MiG-29. On top of that each plane has a total it can lift, inside or out (`maxLoad`): warbirds 0.7 to 2.1 t, a light jet about 1 t, a medium jet 3.2 to 4 t, a big one 5.6 to 7 t. So a warbird takes about 3 bombs, a medium jet 6 and a big strike fighter 11. Heavy bombers take 12 to 24.

Weapons: heat, radar and long-range missiles, anti-radar missiles, anti-ship missiles, torpedoes, rockets, iron, laser and glide bombs, gun pod. Extras: drop tank, jammer pod, targeting pod.

`report.spot` is how far off enemies notice the plane, in km. Drones run and weave once they do.

### Runway, short strips, carrier or vertical

| | Adds | Limit |
| --- | --- | --- |
| Short strips | Fat tyres, stronger legs, mudguard, bigger flaps, reverse thrust | Road 1,200 m, dirt strip 800 m |
| Carrier | Hook, launch bar, folding wings (they spread before the catapult arms), tougher wheels | What the catapult can throw, and what a wire can stop with 15% fuel left |
| Vertical | Lift fan, nozzles that swing down | What the engine can lift straight up, or about half as much again with a short run. Afterburners stay off in the hover. One engine drives a lift fan that adds a lot (F-35B), so single-engine jump jets lift up to 1.1 times full thrust, or 1.5 for a turbofan or turbojet. Two engines just swivel their nozzles: 0.62 of full thrust with afterburners, 0.85 with vectoring engines, 0.95 otherwise |

Where each can go:

| | Runway | Road | Dirt strip | Forward base mat | Pad | Ship |
| --- | --- | --- | --- | --- | --- | --- |
| Any plane on wheels | Yes | | | | | |
| Warbirds, and cargo planes up to the hauler | Yes | Yes | Yes | | | |
| Short strips | Yes | Yes | Yes, unless it has a chin intake | | | |
| Carrier | Yes | Yes | | | | Yes |
| Vertical | Yes | Short run | | Yes | Yes | Yes |

The Take-off tab shows how much room the plane needs today. The choice is on the pause card, and it also sets where home is. `bases.ts` decides. Stop at any base after landing and the ground crew rearm, refuel and patch the plane up.

The brake is an airbrake in the air and wheel brakes on the ground, where it shuts the throttle too.

**Carrier limits.** The catapult (`CAT.E` 12 MJ, plus the engine over 95 m) launches most fighters fully loaded. A wire (`WIRE` 32 MJ) stops a typical modern jet with some fuel and stores left, and only snaps at more than 1.35 times that. The Ops tab warns when a plane can't land aboard with 15% fuel, or can only once its stores are gone. Swing wings take off and land spread, with slats and flaps right along them (1.35 times the flap lift). That makes them the best carrier wing, like the F-14.

`launchMax()` in `sim.ts` works out the limits. Fuel is part of the weight and burns off in flight. Any plane with a refuelling probe can call a tanker. It flies a straight line while you join and take fuel, and only turns for home once it's done.

### Heavy class

Cargo planes (`delivery.ts`), bombers (`bomber.ts`, and `ghost.ts` for the two stealthy ones) and the Tern, a carrier cargo plane (`patrol.ts`). These have their own airframes and upgrades instead of the modular body.

| Bomber | Type | Bombs | Guns | Take-off |
| --- | --- | --- | --- | --- |
| Bunyip | Slow, four radials | 6, 12 or 18 | Up to six turrets, all round | About 450 m |
| Drop Bear | Heavy jet, eight engines in pairs | 12, 18 or 24 | Tail | About 850 m |
| Peregrine | Fast swing-wing, near twice the speed of sound | 8, 12 or 16 | None | About 500 m |
| Boobook | Stealth, all flat facets | 2, 4 or 6 | None | About 1,000 m |
| Manta | Stealth, all wing | 8, 12 or 16 | None | About 1,200 m |

- Iron bombs go in a string of four or six. The bomb aimer centres the string on the target you pick.
- Laser bombs (with the aim pod) and glide bombs go one at a time.
- Gunners pick their own targets and shoot at anyone within reach of their turret.
- An escort fighter or AI wingmen can fly along, or **Fleet command**: two fighters and four drones called in at once. Stealth bombers get stealth fighters and stealth drones.
- The stealth bombers are hard to spot until the bay doors open.
- They need the runway: too big for roads, dirt or ships.

### Recon class (`patrol.ts`)

| Plane | Type | Does |
| --- | --- | --- |
| Petrel | Carrier twin with a turning dish | Sees planes and ground targets 24 to 34 km away. Can lead a fleet |
| Gannet | The same airframe as a sub hunter | Sonar buoys, a tail boom that feels for metal, 2 to 6 torpedoes |
| Needletail | Mach 3, 4 or 6 by stage, but only in the thin air above about 25,000 ft | Camera, from high and fast. Small on radar, very hot |
| Frigatebird | Glider wings, an hour of fuel | Longer-reaching camera, from very high |

The Petrel, Gannet and Tern are one airframe with three mission kits, so any of them can be refitted as another.

Any jet or warbird can carry a **camera pod** instead. It sees about 2.8 nautical miles and only below 5,000 ft, so the job is a fast, low pass.

### My planes

Stock planes never change. The first time you change one, your version is saved under **My planes** and the stock one stays as it was. The bin on its card deletes it, and the Paint tab names, copies, resets and deletes it. Saved in `localStorage` under `pocket-planes-2`: `mine` lists the planes and `specs` holds their parts.

### One engine or two

| | One | Two |
| --- | --- | --- |
| Prop | Nose, tail pusher | On the wings, twin fuselage, push and pull |
| Jet | Tail | Side by side, stacked, under the wings, upper pods, twin fuselage |

`twinLayout()` picks the default from the body and engine.

## Flight test

**Max level** in the view tools is on by default for testing: planes arrive with every upgrade at its top stage. Turn it off to see how they start out.

**Fly it** puts the plane you built on a runway, a carrier or a landing pad with a target range past the far end. Start from a take-off, in the air, or on a landing approach.

| | Phone | Keyboard |
| --- | --- | --- |
| Stick | Left thumb, centred wherever it lands | Arrows, or drag with the mouse |
| Throttle | Slider on the right, stays where you leave it | W and S |
| Guns | Hold Guns | Space |
| Pick a target, next target (needs a flight computer or RIO) | Pick target, Next target | E |
| Wingmen: call or attack, change orders | Round blue button, the pill beside it | R, C |
| Cockpit view | Cockpit | V |
| Radar screen mode: map, air, ground | Tap the radar screen (cockpit view) | M |
| Radar off or on | Hold the radar screen, or the pause card | O |
| Nozzles down or back | Hover, Fly | H |
| Call the tanker, dump fuel | Button appears when it's useful | T |
| Missiles, bombs, rockets, tanks | Tap the round button, Swap to change | F, Q to change |
| Brake | Hold Brake, in the guns' place while the wheels are down | Space or B |
| Wheels | Gear up, Gear down | G |
| Pause, invert the stick, leave | Top right | Esc |

### Phone layout

The right thumb gets a slim throttle and a small stack of buttons. Turn the phone on its side and the layout switches by itself: fire buttons run along the bottom right, switches move to the top corner, and the hangar puts its options down the right side. It is all CSS in `app/index.html`, picked by orientation and height.

### Enemies

- Once something on their side sees you, up to three drones come after you. They chase your tail, fire bursts and sometimes a missile.
- How soon they see you is the **Spotted from** figure in the hangar. The label under your speed says Unseen, Spotted or Hunted.
- **Flying low** hides you. Under about 330 ft fighters notice you from an eighth of the usual distance, the AWACS from a fifth, and missile sites from less than a quarter. The effect fades out by 1,500 ft. They also need a second or two to be sure, and the label says Nearly spotted while they make up their minds.
- **Hills** block their view. Their line of sight has to clear a ridge by up to 110 m (`MASK` in `flight.ts`), so a plane skimming the ground is easily lost. Out of sight, they fly to where you ought to be by now and give up after 3 to 5 seconds. Breaking sight again and again adds up. Below 400 ft over hills a fighter on your tail usually loses you within 15 seconds. Above 600 ft it won't.
- **Their AWACS** circles behind the range. It sees you from further off and lets three come at once. Shoot it down and for 100 seconds they only notice you from half as far, and everyone chasing you loses you.
- **Your AWACS**, Overwatch, calls out who is coming and from where, whatever radar you carry.
- Turn hard to spoil their aim and dodge missiles. Flares go by themselves, armour halves the damage, and the laser turret burns a missile now and then.
- Shoot at a fighter on patrol and it fights back.

#### Dogfights (`dogfight()` in `flight.ts`, `PERF` in `foes.ts`)

Enemy fighters fly on their energy, the same way yours do.

- **Turn rate depends on speed.** Each one turns best at its corner speed. Slower, the wing runs out of lift. Faster, it hits its g limit and the circle gets wider.
- **Hard turns and climbs cost speed.** Diving gains it back. Too slow, the nose drops.
- **They don't match your speed any more.** If you slow down quickly (airbrake, throttle off), one sitting close behind you will fly past.
- **What they do depends on where you are:**
  - In front of them, they attack.
  - Behind them, they break hard into you, with a reversal now and then.
  - Fast deltas often dive away instead and come back for another pass.
- **They only react once they've seen you.** Green pilots react late and only at close range. Aces react early. Few check behind and below, so come up from under their tail.

| Kind | Best turn | Keeps turning | Speed | How to fight it |
|---|---|---|---|---|
| Swept-wing jet | 26°/s | well | slow to pick up | Don't turn with it slowly. Use speed and the vertical. |
| Delta | 23°/s | badly | fast, quick to accelerate | Turn with it and it soon runs out of speed. Don't chase it when it runs. |
| Big twin | 28°/s | well | lots of power | The hardest one. Pick your moment or use missiles. |

Pilot skill scales these from 0.85× (green) to 1.2× (aces).

Your own planes differ just as much. At their corner speed:

| Your planes | Best turn | Corner speed |
|---|---|---|
| Light warbirds | 39 to 46°/s | 200 to 290 kt |
| Early jets | about 40°/s | about 270 kt |
| Modern fighters | about 35°/s | about 340 kt |
| Heavy jets | about 24°/s | over 400 kt |

At 600 kt a modern fighter manages only about 18°/s, and at full afterburner much less. In a fight the HUD shows **Best turn N kt** in amber when you're well off your corner speed.
- Planes with no weapons are left alone. So is anyone landing at home or on the tanker. The pause card can switch hunting off.

`hunt()`, `shootAt()` and `guard()` in `flight.ts` do this.

### Missions and the war (`missions.ts`, `front.ts`, `room.ts`)

**Missions** in the hangar opens the briefing room: the war map, what to fly next, the tech tree and your record. Thirteen jobs, each with up to three bars for how well it was flown.

| Mission | Needs | Winning it |
| --- | --- | --- |
| Hold the line (patrol) | Guns or air-to-air | Fewer enemy fighters for a while |
| Take pictures | A camera plane or pod | Sites go on the map |
| Under the wire | Bombs or rockets | Destroys a depot or bunker. Past the forward base stay below 500 ft: a few seconds above it raises the alarm and everything comes up |
| Kick the door in | Bombs, rockets, anti-radar | Two missile sites gone |
| Cut off (airdrop) | Any cargo plane | Pay |
| Stock the forward base | Cargo plane that lands on dirt | Fighters can rearm there |
| Something under the water | Sub hunter | Our carrier moves up and becomes a base |
| Guard the ship | Guns or air-to-air | Fewer fighters |
| Bring them home (escort) | Guns or air-to-air | Two friendly bombers destroy their target |
| Flatten the yard | Bombs | Fewer fighters. 16 stores, 8 to win. A heavy bomber gets nearly all of them in one pass. A strike fighter gets about 10, so a clean sweep takes a second trip |
| The long way round | Bombs and a refuelling probe | Their fighters have nowhere close to land. Runway and road are cratered and you only get 15% fuel, so you meet the tanker on the way to their airfield 13 nm past the forward base. Two iron bombs or one guided bomb per hangar, four of six to win |
| A long way out | Anti-ship weapons | Their carrier gone, half their fighters with it. Half fuel and no tanker, so start from the ship |
| A strip by the river (optional) | Any cargo plane | A second strip and mat further north |
| Clear the channel (optional) | Anything that shoots | A second station for the carrier, far north |

The war is kept in `front.ts` (`localStorage`, `pocket-planes-war`). Destroyed sites stay destroyed, also in free flight, until they are rebuilt (one every four missions) or the front moves. Two short-range missile sites and a depot are the **front line**: with all three gone the forward base opens. When every land site is gone the front moves, everything is dealt out again and it gets harder. Deliveries cross ground that missile sites and fighters cover, so the briefing counts them and it pays to clear them first. Friendly bombers get shot at by missile sites too.

A `Sortie` is one mission being flown. It spawns planes and buildings, writes the corner line and the markers, and decides when it's won. Enemies with `plan` fly themselves, `post` is where a fighter circles, `prey` is one of ours it goes for. Named aces (black, yellow tips) turn up after a few kills.

### Weapons for one flight (`loadout.ts`)

The briefing has a **Weapons** section: plus and minus for each store the plane can take, a carried-weight bar, As built, Empty and a refuelling probe switch. It only changes this flight, so a stock plane stays stock. A store with no free hardpoint left is hidden, and a line says why. In a career only unlocked stores show, plus whatever the plane came with.

**Ground crew.** Land and stop at any base with a crew in the middle of a mission and a card comes up with the same picker. Rearm with the same load or a different one, then take off again. In Flatten the yard, once 8 stores are down, the card also offers to finish there. Fuel is topped up only to the mission's limit.

### Career (`career.ts`)

Off by default, so everything is unlocked for testing. Turn it on under Missions, Record. You start with the Larrikin and 300 credits. Missions pay, and credits buy planes and parts. Missions stay out of reach until you own something that can fly them. The tech tree has five branches, each part comes after the ones it builds on, and a part bought once fits any plane. Stock planes keep the parts they come with. `bill()` works out what a build still needs.

**Running costs.** Each career mission ends in one bill. Launching costs 1.3% of the plane's price (the Larrikin is free), each weapon fired has a price, guns are free, and repairs go by damage. No damage, no repair bill. Losing the plane costs 12% of its price, up to 480. You keep the plane. A bill never takes you below zero. Kills pay: fighter 25, raider 60, AWACS 120, ace 200, ship 90, carrier 250.

**Their planes go by the front, not by yours** (`ERAS` in `front.ts`). Five steps, from old swept-wing jets at 140 m/s to big twins at 335 m/s, then it stops getting harder. They only step up when you win a front, and winning one pays a bonus of 500 to 1,500, so one front pays for roughly the plane the next one asks for. With the career off they match whatever you fly.

### Airfield and ship defences (`guard.ts`)

The airfield has two radar guns and a missile launcher. The carrier has three close-in guns and a launcher of eight. They cover 3 nm. Nobody starts on you in there, and about three in four of the fighters chasing you turn back at the edge. The rest get missiles from 2.8 nm and guns from under a mile. The turrets really turn before they fire, and they hold fire when you are in the way.

- The ship's guns also shoot down missiles coming at you, and stop about a third of the bomb runs on the ship.
- What they shoot down doesn't count as yours and pays nothing.
- In Hold the line and Guard the ship nobody turns back, and each launcher has only two missiles, so the job is still yours.

### Damage (`damage.ts`)

Hits leave holes where they land. Every so often something breaks: an engine (a twin keeps going on the other), a wing (pulls to one side, less g), the tail (wanders), a fuel tank (leaks), or the radar. It smokes, streams or burns from that spot, and the windscreen cracks. The corner of the screen lists what is broken and a green marker points at the nearest place to land. Rearming on the ground repairs it. Planes you shoot down trail smoke and fall instead of vanishing.

### Time of day and weather (`weather.ts`)

Pick day, dusk or night and clear, cloudy or rain on the start card. Missions get a forecast that stays the same until you fly the next one, and you choose the time of day in the briefing. `light()` holds every colour and brightness, and `Flight.weather()` can change it in the air.

- **Night:** fighters notice you from 60% as far (dusk 88%). Runways, pads, the ship, farmhouses and wingtips light up, and you can see other planes' engines.
- **Cloud** sits at 5,600 ft. Inside it fighters lose sight of you. Radar still sees you, including missile sites and their AWACS.
- **Rain** comes with solid cloud. Heat-seekers reach 70% as far on both sides, and they, cameras and lasers can't see through the cloud. Fighters notice you from 75% as far. Brakes grip less.

### Sending a plane (`share.ts`)

**Paint, Send a link** makes a link holding what differs from the stock plane. Whoever opens it gets the plane under My planes. Every value in a link is checked against what the hangar can set, and anything else is dropped.

### Over the river (`war.ts`)

Past the practice range are four missile sites, a bunker and two depots, with a carrier and two ships about 25 km from ours. They are hidden until somebody finds them, and what you find is kept on the **Map** (pause card) for later flights. "Start the war again" deals a new layout.

- **Find them** with a camera plane's Photo button, by flying close, with a radar plane, or by hearing their radars with anti-radar missiles aboard. Or go in blind: a site shows up when it fires at you.
- **Missile sites and ships** need about three seconds of clear radar view before they fire. Hills, river valleys, low flying and stealth all break that view, and a missile that loses its radar misses.
- **Anti-radar missiles** home on anything with a radar: missile sites, radars and ships.
- **Anti-ship missiles** drop to about 30 ft above the waves and home on ships only. They need a radar. A ship's guns stop about one in three, so send several at once. A ship takes one hit, the carrier two.
- **Torpedoes** go on warbirds, jets and the Gannet. Drop one below 200 ft and 370 kt and it runs for the nearest ship or submarine in front of it. Faster or higher and it breaks up.
- **The submarine** moves about north of our carrier. Each buoy that hears it draws a ring, and it is somewhere on that ring. Three rings mark the spot, then drop a torpedo near it.

### Height

Engines burn about 70% more fuel at sea level than at 2,500 m, and three times as much on afterburner. Up high they burn less. Low flying hides you too: see Getting spotted.

### Smoke and heat (`exhaust.ts`)

| Engine | Smoke at full dry power | Heat |
| --- | --- | --- |
| Prop | Thin blue-grey, almost none on a turboprop | Cool |
| Turbofan | Some on Mk I, none by Mk III | Cool |
| Turbojet | Heavy on Mk I, easing with each stage | Warm |
| Afterburner | Heavy on Mk I. Lighting the burner burns most of it up | Hot, very hot with the burner lit |
| Vectoring | Little | Warm, hot with the burner lit |
| Ramjet | Little | Very hot all the time |

- A smoke trail shows you up from as far as 3.8 nautical miles, even when you are stealthy or low.
- Heat sets how far off their heat-seekers can lock on, and how well flares work. Throttle right back and a missile already on its way can lose you.
- Engines on top of the body (dorsal) hide their heat behind the tail. Stealth builds cool theirs.
- Your own heat-seekers reach further from behind a target than from in front.

### Wingmen

Pick who flies with you on the Special tab.

| | Wingman | AI wingmen |
| --- | --- | --- |
| How many | 1, in a copy of your plane | 3 small drones |
| When | Beside you the whole flight | Called in, 75 seconds on station, then 60 before they can come back |
| Carries | 6 missiles, 4 bombs | 2 missiles and 2 bombs each |
| Aim | Rarely misses | Misses about four in ten |
| Attack | One target | Up to three targets at once |

They have their own button: it calls them in, then sends them at your target or the nearest one. The small button beside it gives their orders: **Hunt air** (the default) and **Hunt ground** send them after the nearest enemy of that kind by themselves, spread over several targets and never more than about 6 nm from you; **Hunt both** (a fleet) puts the fighters on planes and the drones on the ground; **Stay close** keeps them beside you until you send them at your target. AI wingmen need a flight computer or a second seat.

Enemy fighters fight back. One that a wingman is chasing, or that simply finds one close by, may turn on it instead of you, and comes back for you later. A wingman with a fighter on its tail breaks hard; a good pilot breaks earlier and longer than a drone, but neither always gets away. Gunfire wears them down and they can be shot out of the sky (a wingman 70, a drone 40). Enemies break when a missile is coming, and the better their pilot, the more often a wingman's missile misses. Code: `wing.ts`.

### Dropping bombs

A bomb wrecks what it lands within about a target's width of: an iron bomb's fireball is 62 m across, but it only destroys things within about 28 m, and less the further out they are. A hardened target needs a direct hit or two close ones.


- **Iron bombs, on your own:** the yellow mark shows where they would land. Press the button yourself.
- **Iron bombs with a RIO or flight computer:** tap Pick target, then fly so the ring sits on the line. The bar slides down the line, and the bomb goes when it reaches the ring. Too far off the line and they hold it. You can still drop by hand.
- **Laser bombs:** lock on, drop, and keep the target within 9 km and in view until it hits. A hill in the way or your own plane's back breaks the laser, and the bomb falls wide unless you get it back in time.
- **Glide bombs:** lock on and leave. They find their own way.

`bombRun()` and `lase()` in `flight.ts` do this.

Turns are about 45% tighter than the wings alone would manage below the speed of sound, fading to 12% above it (`TIGHT` in `sim.ts`).

Smooth steering: the stick picks a turn and a climb, and the plane banks and pulls to match without going past its safe g. A touch of rudder starts the turn while the wings are still rolling. Let go and the wings level: a climb carries on while there is speed for it, a dive pulls out, and with the wheels down it holds the approach path.

The radar screen in the cockpit has three modes. Tap it to step round them: **A-A** shows only aircraft, with a line for where each tracked one is heading. **A-G** shows the ground, with SAM rings, sites found earlier (dim), and radars drawn as diamonds; with an anti-radar missile picked it reads **ARM**, rings the radars and dims everything else. **MAP** is north up and scales itself to take in home and the job: bases (H is home), sites found, the job markers, friends, the tanker and your own arrow. Picking a weapon switches the screen to suit (air-to-air missiles to A-A, bombs and air-to-ground missiles to A-G). Planes with no radar keep the compass.

**Sensors** (radar tab, Jet age and Modern). A **long-range camera** under the chin (the F-14's) picks out planes and ground targets far ahead in a narrow cone, 8 nm (11 on Modern), in daylight and with nothing in the way. **Infrared search** (a glass ball ahead of the windscreen, as on the MiG-29 and Typhoon) follows hot planes within about 60° of the nose without any radar, 5 nm (8 on Modern), further for afterburners, less for planes down low against the ground, night or day; it also lets heat missiles lock a third further out. **Both** go in one chin pod (F-14D). On a stealth jet they share one faceted window under the nose (F-35). The **datalink** shows every aircraft your radar plane can see: it orbits behind your lines and loses only low flyers behind hills.

**Radar off.** Hold the radar screen (or use the pause card) and the radar goes quiet. Enemies notice you about a quarter later, missile sites included. Radar and anti-ship missiles cannot lock, and your own radar contacts disappear: what is left is your eyes, the sensors and the datalink. On the radar screen a filled dot is your own radar (or your eyes), a ring is the camera, infrared or the datalink. Datalink tracks and wingmen carry a line for where they're heading; in A-A the locked target's height is at the bottom right, in thousands of feet.

The cockpit view has two small mirrors (`mirrors.ts`). Anyone behind you is ringed in them. Full control, on the pause card, makes the stick roll and pull directly.

In a hover the throttle's middle band holds height, and the stick turns and moves forward or back.

| File | Does |
| --- | --- |
| `sim.ts` | Flight model. Takes its numbers from the hangar report, so heat, wing overload, top speed, fuel and balance all carry over. Dropping stores calls `retune()`, so the plane gets lighter and faster |
| `flight.ts` | Targets, weapons, effects and chase camera |
| `cab.ts` | Cockpit view and radar scope |
| `bases.ts` | Where each plane can fly from |
| `war.ts` | Hidden enemy sites, missile radars, the submarine, the recon camera and the map |
| `wing.ts`, `mirrors.ts` | Wingmen, and the cockpit mirrors |
| `land.ts` | Terrain, sea, airfield, road, forward base, carrier and trees. `height()` in code and in the shader must stay the same formula |
| `cockpit.ts` | Thumb controls, keyboard, head-up display, pause and crash card |
| `rig.ts` | Moves the plane's parts, shared by the hangar and flight |

### Landing on the ship (`boat.ts`)

| Plane | Gets |
| --- | --- |
| Warbird | A man with paddles. Arms high means you are high, arms low means low, waving overhead means go round |
| Jet age | The landing lens: an orange ball that sits level with the green lights when you are on the path, climbs when you are high and sinks to red when you are low. Flashing red means go round |
| Modern | The same lens, plus green boxes in the sky to fly through |

The same lights are drawn at the left of the screen, big enough for a phone, with three speed lights beside them (arrow down slow, ring right, arrow up fast) and a line-up mark under them. A landing officer talks you down, waves you off when it won't work, and marks every pass from Rough to Perfect. The path ends at wire 3. Red lights hang off the stern in line with the deck: when they make one straight line with the deck lights, you are lined up.

### Units (`units.ts`)

On screen: knots, feet, feet a minute, nautical miles, Mach and g. Weights stay in kg and tonnes. The code itself works in metres and seconds, and only turns them into words at the last moment.

## Using the planes in the game

    import { Kit } from './materials';
    import { buildModular } from './modular';     // combat and aerobatic
    import { buildDelivery } from './delivery';   // cargo planes
    import { buildBomber } from './bomber';       // bombers
    import { buildPatrol } from './patrol';       // carrier twin and spy planes
    import { analyse } from './systems';

    const kit = new Kit(isMobile, anisotropy);    // once
    const plane = buildModular(spec, kit);
    scene.add(plane.group);
    const report = analyse(spec, plane.stores, plane.wingKg);   // speed, heat, g limit, warnings

A built plane hands back the parts the flight code needs to move: `controls`, `props`, `flames`, `nozzles`, `swing`, `gear` and `bay`, each with its pivot and axis. Nose points to +Z, up is +Y, units are metres.

`rack` lists every store as a separate piece that can be released, and `muzzles` is where the guns fire from.

All performance numbers are first-guess game values and are not tuned yet.
