# Pocket Planes: hangar and configurator

TypeScript + Three.js + Vite. Every model is generated in code, so there are no asset files.

    npm install
    npm run dev      # local server
    npm run build    # writes one self-contained dist/index.html

`dist/index.html` runs offline and can be uploaded to GitHub Pages as it is.

## Using the planes in the game

    import { Kit } from './materials';
    import { buildModular } from './modular';     // combat and aerobatic
    import { buildDelivery } from './delivery';   // delivery

    const kit = new Kit(isMobile, anisotropy);    // once
    const plane = buildModular(spec, kit);
    scene.add(plane.group);

A built plane hands back the parts the flight code needs to move: `controls` (ailerons, elevators, rudders, canards), `props`, `flames`, `nozzles`, `swing`, `gear` and `bay`, each with its pivot and axis. Nose points to +Z, up is +Y, units are metres.

| File | What it holds |
| --- | --- |
| `src/specs.ts` | Fleet presets, upgrade names, weight and performance formulas |
| `src/modular.ts` | The one modular airframe for combat and aerobatic planes |
| `src/delivery.ts` | The four delivery airframes |
| `src/parts.ts` | Props, nozzles, engine pods, weapons, undercarriage, cockpits |
| `src/geo.ts` | Lofted bodies, airfoil wings, decal patches |
| `src/materials.ts` | Panel texture, paint schemes, decals, glass, flame |
| `src/scene.ts`, `src/viewer.ts`, `src/main.ts` | Hangar, camera and animation, interface |

The performance numbers in `specs.ts` are first-guess game values and are not tuned yet.
