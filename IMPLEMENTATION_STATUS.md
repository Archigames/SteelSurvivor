# Implementation status

## Decisions that differ from the design file

- Runs last 15 minutes, not 12. The final boss spawns at 15:00 and must be destroyed to win.
- The main cannon has three ranks, like the mounted weapons.
- The turret sits on a raised neck, so the cannon swings over the six mounts.
- Hardpoints sit further apart than the suggested coordinates, so any weapon fits any mount.
- Enemies are instanced and animated on the GPU from the first enemy type, not in phase 7.
- Shots pass over scenery, so a weapon with a target is never blocked by a container.

## Phase 1: foundation (done)

Start screen, arena with props and a visible boundary wall, tank with moving tracks, follow camera,
tank and arcade steering, dash, pause.

## Phase 2: combat (done)

Grunt enemy, packs spawning off screen, automatic main cannon, damage both ways, XP shards, game over, restart.
XP is counted but does nothing until phase 4.

## Phase 3: mounted weapons (done)

Six hardpoints, six weapons with three ranks each, attach and upgrade animations, test bench, performance test.

## How it was checked

- `npm test`: every weapon at every rank stays inside its mount and clear of the turret in all directions;
  every weapon kills on its own while the hull turns; cannon, autocannon and rocket shots leave the muzzle along
  the barrel; enemies never end up inside the hull; driving behaves the same at 30 and 144 frames per second.
- Headless Chromium: start, driving in both modes, arena wall, all weapons and ranks, death, restart six times
  without leftover objects, and the performance test from start to result.

## Known limits

- Frame rate has not been measured on a real graphics card. Use the performance test in the test bench.
- No sound yet (phase 6).
- Balance is provisional until level-ups set the pace of upgrades.
- At 15:00 a message marks where the boss will arrive. The run carries on, so it cannot be won yet.

## Next

Phase 4: level-ups with three choices, vehicle upgrades and run statistics.
