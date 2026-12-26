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
tank steering on the keyboard, arcade steering on a controller, dash, pause.

## Phase 2: combat (done)

Grunt enemy, packs spawning off screen, automatic main cannon, damage both ways, XP shards, game over, restart.

## Phase 3: mounted weapons (done)

Six hardpoints, six weapons with three ranks each, attach and upgrade animations, test bench, performance test.

## Phase 4: progression (done)

XP thresholds, three-card level-up screen (mouse, keys 1 to 3, arrows or controller), seven vehicle upgrades with
visible parts, field repairs, four weapon bonuses, and run statistics with damage per weapon. A new weapon is always
among the cards while a mount is free.

## How it was checked

- `npm test`: every weapon at every rank stays inside its mount and clear of the turret in all directions;
  every weapon kills on its own while the hull turns; cannon, autocannon and rocket shots leave the muzzle along
  the barrel; enemies never end up inside the hull; driving behaves the same at 30 and 144 frames per second.
- Headless Chromium: start, driving in both modes, arena wall, all weapons and ranks, death, restart six times
  without leftover objects, and the performance test from start to result.

## Known limits

- The performance test ran at 240 FPS on a Radeon RX 6950 XT (1653 × 1214, 200 enemies, slowest 1% at 233 FPS).
  Weaker graphics cards have not been measured.
- Controller support was checked with a simulated gamepad only.
- No sound yet (phase 6).
- Pace was tuned with a driving bot: sensible picks reach about level 29 near 15:00, random picks die around 8 to
  10 minutes. It has not been tuned with people yet, and more enemy types will change it.
- At 15:00 a message marks where the boss will arrive. The run carries on, so it cannot be won yet.

## Next

Phase 5: the remaining enemy types, elites and the final boss at 15:00.
