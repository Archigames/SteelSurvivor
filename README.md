# IRON SWARM

A 3D horde-survival game for desktop browsers. You drive a tank, and every weapon you gain is bolted onto it.

**Current state: phases 1 to 3 of 7.** Driving, combat with one enemy type, and all six mounted weapons work.
Level-ups, more enemy types, the final boss and sound come in later phases. See
[IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## Run it

Needs Node.js 22 or newer.

```sh
npm install
npm run dev      # play at http://localhost:5173
npm run build    # type-check and build into dist/
npm run preview  # serve the build
npm test         # mount-fit, weapon, enemy and driving tests
```

## Controls

| Input | Action |
|---|---|
| W A S D or arrows | Drive |
| Space | Dash (8 s cooldown) |
| 1 to 6 | Add or upgrade a weapon |
| 7 | Upgrade the main cannon |
| T | Test bench |
| F | Performance readout |
| Mouse wheel | Zoom |
| Esc or P | Pause |

With a controller: left stick or D-pad drives, A dashes and confirms, Start pauses. The keyboard uses tank
steering, and the controller uses arcade steering: the tank heads where you push the stick.

Keys 1 to 7 and the test bench stand in for level-ups until phase 4.

## Weapons

All have three ranks, and each rank changes the model.

| Weapon | Attack |
|---|---|
| Main Cannon | Heavy shell with a small blast. Rank 3 has twin barrels |
| Twin Autocannon | Fast bursts at the nearest enemy |
| Rocket Pods | Homing rockets aimed at groups |
| Flamethrower | Short cone of fire that keeps burning |
| Tesla Coil | Lightning that jumps between enemies |
| Mortar | Lobs shells into distant crowds |
| Railgun | Charges, then cuts through the longest line it can find |

## Where things are

- `src/game/GameConfig.ts`: every balancing number
- `src/weapons/modules/`: one file per weapon, with its model and its attack
- `src/enemies/`: swarm simulation, and rendering in one draw call per type
- `src/player/`: driving, tank model, hardpoints
