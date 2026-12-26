# IRON SWARM

A 3D horde-survival game for desktop browsers. You drive a tank, and every weapon you gain is bolted onto it.

**Current state: phases 1 to 5 of 7.** A full 15-minute run works, from the first Grunt to the final boss, with
victory and defeat. Sound and polish come next. See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## Run it

Needs Node.js 22 or newer.

```sh
npm install
npm run dev      # play at http://localhost:5173
npm run build    # type-check and build into dist/
npm run preview  # serve the build
npm test         # mount-fit, weapon, enemy, boss, driving and level-up tests
```

## Controls

| Input | Action |
|---|---|
| W A S D or arrows | Drive |
| Space | Dash (8 s cooldown) |
| 1 to 3 | Choose an upgrade when you level up |
| T | Test bench |
| F | Performance readout |
| Mouse wheel | Zoom |
| Esc or P | Pause |

With a controller: left stick or D-pad drives, A dashes and confirms, Start pauses. The keyboard uses tank
steering, and the controller uses arcade steering: the tank heads where you push the stick.

While the test bench is open, keys 1 to 7 hand out weapons and ranks directly. It also has buttons that call a
Warden or skip straight to the boss.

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

## Enemies

New types join as the run goes on. Red marks on the ground show where an attack will land.

| Enemy | Behavior |
|---|---|
| Grunt | Walks at you in packs |
| Runner | Fast and fragile |
| Spitter | Keeps its distance and spits acid |
| Exploder | Stops next to you and blows up. The blast also hurts other enemies |
| Brute | Slow, very tough, hits hard |
| Warden | Elite. Speeds up its allies and charges down a marked lane. Destroying it repairs 20 armor |
| Scrap Titan | Final boss at 15:00. Shot volleys, a ground slam and a barrage. Faster below half health |

## Vehicle upgrades

Each has three ranks and adds parts to the tank. Some also improve one weapon.

| Upgrade | Per rank | Weapon bonus |
|---|---|---|
| Reinforced Armor | +25 maximum armor, 10% less damage taken | |
| Engine Tuning | +10% speed and acceleration | Flamethrower: +20% damage while driving fast |
| Improved Tracks | +15% turning and grip | |
| XP Optics | Collects XP from 35% further away | |
| Rapid Loader | 9% faster reload | Tesla Coil: +1 jump |
| Targeting Computer | +10% weapon range | Rocket Pods: +10% blast. Railgun: 2 more enemies |
| Emergency Booster | Dash recharges 1.5 s sooner, lasts longer | |

Field Repairs restores 45 armor and only appears when the tank is damaged.

## Where things are

- `src/game/GameConfig.ts`: every balancing number
- `src/weapons/modules/`: one file per weapon, with its model and its attack
- `src/enemies/`: swarm simulation, attacks (`behaviors.ts`), and rendering in one draw call per type
- `src/player/`: driving, tank model, hardpoints, vehicle upgrades
- `src/progression/`: XP, levels and which cards are offered
