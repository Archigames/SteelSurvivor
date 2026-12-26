import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BOSS, ELITE, ELITE_TIMES, ENEMIES, MAX_RANK, MAXED_OUT_REPAIR, MOUNTED_WEAPONS, PLAYER, REPAIR, RUN, type WeaponId } from './GameConfig';
import { StateController, type GameState } from './GameState';
import { CollisionWorld } from './CollisionWorld';
import { DifficultyDirector } from './DifficultyDirector';
import { Controller } from './Controller';
import { Input } from './Input';
import { Tank } from '../player/Tank';
import type { DriveInput } from '../player/TankController';
import { EnemyManager } from '../enemies/EnemyManager';
import { EnemyRenderer } from '../enemies/EnemyRenderer';
import { EnemyShots } from '../enemies/EnemyShots';
import { Hazards } from '../enemies/Hazards';
import { HealthBars } from '../enemies/HealthBars';
import { EnemySpawner } from '../enemies/EnemySpawner';
import { ExperienceSystem } from '../progression/ExperienceSystem';
import { rollChoices, type BuildState, type Choice } from '../progression/UpgradeManager';
import { Pickups } from '../progression/Pickups';
import { RunStats } from '../progression/RunStats';
import { Projectiles } from '../weapons/Projectiles';
import { WeaponManager } from '../weapons/WeaponManager';
import type { WeaponContext } from '../weapons/Weapon';
import { buildBattlefield } from '../world/Battlefield';
import { CameraRig } from '../world/CameraRig';
import { Effects } from '../world/Effects';
import { HUD } from '../ui/HUD';
import { Screens } from '../ui/Screens';
import { Thumbnails } from '../ui/Thumbnails';
import { UpgradeScreen } from '../ui/UpgradeScreen';
import { BENCH_ORDER, TestBench } from '../ui/TestBench';
import { h } from '../ui/dom';
import { FrameRecorder } from '../utils/Performance';

/** Longest gap that is simulated, so a tab switch cannot cost seconds of damage. */
const MAX_FRAME = 0.1;
const MAX_STEP = 1 / 30;
const BENCHMARK = { warmup: 5, duration: 20 };
const SUN = new THREE.Vector3(-22, 42, 16);

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig = new CameraRig();
  readonly collision = new CollisionWorld();
  readonly effects: Effects;
  readonly tank: Tank;
  readonly enemies: EnemyManager;
  readonly projectiles: Projectiles;
  readonly weapons: WeaponManager;
  readonly pickups: Pickups;
  readonly spawner: EnemySpawner;
  readonly director = new DifficultyDirector();
  readonly stats = new RunStats();
  readonly experience = new ExperienceSystem();
  readonly state = new StateController((next, prev) => this.onState(next, prev));

  private readonly enemyRenderer: EnemyRenderer;
  private readonly healthBars: HealthBars;
  private readonly sun = new THREE.DirectionalLight(0xffe9c4, 3.1);
  private readonly input: Input;
  private readonly controller = new Controller();
  private readonly hud = new HUD();
  private readonly screens: Screens;
  private readonly upgradeScreen: UpgradeScreen;
  private readonly bench: TestBench;
  private readonly readout = h('pre', 'readout');
  private readonly recorder = new FrameRecorder();
  private readonly drive: DriveInput = { forward: 0, right: 0, dash: false };
  private readonly weaponContext: WeaponContext;
  private lastFrame = 0;
  private wallNotice = 0;
  private nextElite = 0;
  private assaultCalled = false;
  private bossCalled = false;
  private bossKilled = false;
  /** Counts down the boss entrance, then the moment between its death and victory. */
  private sceneTimer = 0;
  private clearField = false;
  /** Seconds into the performance test, or -1 when it is not running. */
  private benchTime = -1;
  private benchEnemies = 0;
  private fps = 60;
  private workMs = 0;
  private readoutTimer = 0;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.setupLight();

    this.effects = new Effects(this.scene);
    buildBattlefield(this.scene, this.collision);
    this.tank = new Tank(this.collision, this.effects);
    this.scene.add(this.tank.model.root);
    this.enemies = new EnemyManager(this.collision, this.effects, {
      onDamaged: (source, amount) => this.stats.addDamage(source, amount),
      onKilled: (e) => {
        this.stats.kills++;
        if (e.def.id === 'boss') this.onBossKilled(e.x, e.z);
        else this.dropXp(e.x, e.z, e.def.xp);
        if (e.def.id === 'elite' && !this.bossKilled) {
          this.tank.repair(ELITE.repair);
          this.hud.message(`${e.def.name} destroyed. Armor repaired`, 2.5);
        }
      },
      onAttack: (amount, x, z) => this.hurtTank(amount, x, z),
      onRage: (boss) => this.hud.message(`The ${boss.def.name} is enraged`, 3),
    }, new EnemyShots(this.scene, this.effects), new Hazards(this.effects));
    this.healthBars = new HealthBars(this.scene, this.rig.camera);
    this.enemyRenderer = new EnemyRenderer(this.scene);
    this.projectiles = new Projectiles(this.scene, this.enemies, this.effects);
    this.weapons = new WeaponManager(this.tank.model);
    this.pickups = new Pickups(this.scene, this.effects, (xp) => {
      this.stats.xp += xp;
      this.experience.add(xp);
    });
    this.spawner = new EnemySpawner(this.enemies, this.director, this.rig.camera, this.collision);
    this.weaponContext = { enemies: this.enemies, projectiles: this.projectiles, effects: this.effects, hullYaw: 0, speedRatio: 0 };
    this.upgradeScreen = new UpgradeScreen(new Thumbnails(this.renderer, this.scene.environment), (c) => this.choose(c));

    this.screens = new Screens({
      start: () => this.startRun(),
      resume: () => this.state.set('PLAYING'),
      restart: () => this.startRun(),
    });
    this.bench = new TestBench({
      acquire: (id) => this.acquire(id),
      levelUp: () => this.experience.add(this.experience.needed - this.experience.progress),
      heal: () => this.tank.repair(this.tank.stats.maxHealth),
      maxAll: () => this.maxAll(true),
      stripAll: () => this.weapons.reset(),
      toggleGod: () => (this.tank.godMode = !this.tank.godMode),
      toggleSpawning: () => !(this.spawner.enabled = !this.spawner.enabled),
      spawnHorde: () => {
        for (let i = 0; i < 8; i++) this.spawner.spawnPack(5, this.tank.control.x, this.tank.control.z);
      },
      skipMinute: () => (this.stats.time += 60),
      callElite: () => this.callElite(),
      callBoss: () => (this.stats.time = Math.max(this.stats.time, RUN.bossSpawnTime)),
      benchmark: () => this.startBenchmark(),
    });
    this.readout.hidden = true;
    ui.append(this.hud.root, this.bench.root, this.readout, this.upgradeScreen.root, this.screens.root);
    this.input = new Input((code) => this.onKey(code), (z) => this.rig.addZoom(z));

    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state.is('PLAYING') && this.benchTime < 0) this.state.set('PAUSED');
    });
    this.resize();
    this.showMenu();
  }

  /* ------------------------------ set-up ------------------------------- */

  private setupLight(): void {
    const sky = 0xb3a88e;
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.Fog(sky, 62, 125);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight(0xcfdcf0, 0x6b5a40, 1.15));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera;
    c.left = -34;
    c.right = 34;
    c.top = 34;
    c.bottom = -34;
    c.near = 5;
    c.far = 110;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);
  }

  private resize(): void {
    const w = window.innerWidth;
    const hgt = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(w, hgt, false);
    this.rig.resize(w / hgt);
    const pixels = this.renderer.getDrawingBufferSize(new THREE.Vector2()).y;
    this.effects.setPointScale(pixels / (2 * Math.tan(THREE.MathUtils.degToRad(this.rig.camera.fov / 2))));
  }

  /* ------------------------------- flow -------------------------------- */

  private onState(next: GameState, prev: GameState): void {
    this.screens.show(next);
    const inRun = next !== 'MENU';
    this.hud.root.hidden = !inRun;
    this.bench.root.classList.toggle('available', next === 'PLAYING');
    if (prev === 'PLAYING') this.input.release();
  }

  private clearRun(): void {
    this.stats.reset();
    this.experience.reset();
    this.upgradeScreen.close();
    this.tank.reset();
    this.tank.godMode = false;
    this.enemies.clear();
    this.projectiles.clear();
    this.pickups.clear();
    this.effects.clear();
    this.weapons.reset();
    this.applyUpgrades();
    this.director.update(0);
    this.spawner.reset();
    this.bench.resetToggles();
    this.hud.reset();
    this.input.release();
    this.benchTime = -1;
    this.nextElite = 0;
    this.assaultCalled = this.bossCalled = this.bossKilled = false;
    this.sceneTimer = 0;
    this.clearField = false;
    this.rig.spotlight = null;
    this.director.bossFight = false;
    this.wallNotice = 0;
    this.rig.snap(0, 0);
  }

  /** The menu shows off a fully built tank, driven by nobody. */
  private showMenu(): void {
    this.clearRun();
    this.maxAll(false);
    this.hud.root.hidden = true;
  }

  startRun(): void {
    this.clearRun();
    this.state.set('PLAYING');
    this.hud.message('Destroy enemies and collect their green shards to level up', 5);
  }

  startBenchmark(): void {
    this.startRun();
    this.maxAll(false);
    this.tank.godMode = true;
    this.spawner.fillToCap = true;
    this.stats.time = RUN.bossSpawnTime - 60;
    this.benchTime = 0;
    this.benchEnemies = 0;
    this.hud.message('Performance test running. Hands off for 25 seconds', 25);
  }

  private finishBenchmark(): void {
    const report = this.recorder.report();
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.benchTime = -1;
    this.hud.reset();
    this.screens.showResult({
      ...report,
      enemies: this.benchEnemies / Math.max(1, report.frames),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      resolution: `${size.x} × ${size.y}`,
      gpu: String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
    });
    this.state.set('PAUSED');
  }

  /* ----------------------------- level-ups ------------------------------ */

  private buildState(): BuildState {
    return {
      weaponRank: (id) => this.weapons.rankOf(id),
      freeMounts: this.weapons.freeMounts,
      upgrades: this.tank.upgrades,
      healthRatio: this.tank.health / this.tank.stats.maxHealth,
      level: this.experience.level - this.experience.pending + 1,
    };
  }

  /** Opens the next waiting level-up. The run is frozen until a choice is made. */
  private openLevelUp(): void {
    const build = this.buildState();
    const choices = rollChoices(build);
    this.experience.pending--;
    if (!choices.length) {
      this.tank.repair(MAXED_OUT_REPAIR);
      return;
    }
    this.state.set('LEVEL_UP');
    this.upgradeScreen.open(choices, build, build.level, this.experience.pending);
  }

  private choose(c: Choice): void {
    const t = this.tank.control;
    if (c.kind === 'weapon') this.acquire(c.id);
    else if (c.kind === 'repair') this.tank.repair(REPAIR.amount);
    else {
      this.tank.upgrade(c.id);
      this.applyUpgrades();
    }
    if (c.kind !== 'weapon') {
      this.effects.sparks(t.x, 2, t.z, 26, 8);
      this.effects.ring(t.x, t.z, 3, 10, 0.45, 0.9, [1, 0.85, 0.42]);
    }
    // A moment to find your bearings before anything can hurt you.
    this.tank.shield = Math.max(this.tank.shield, 1);
    this.state.set('PLAYING');
    if (this.experience.pending > 0) this.openLevelUp();
  }

  /** Hands the tank's current upgrades to everything that depends on them. */
  private applyUpgrades(): void {
    this.weapons.setModifiers({ player: this.tank.stats, ranks: this.tank.upgrades });
    this.pickups.reach = this.tank.stats.pickup;
  }

  private acquire(id: WeaponId): void {
    this.weapons.acquire(id, this.tank.control.yaw);
  }

  private maxAll(animate: boolean): void {
    for (const id of [...MOUNTED_WEAPONS, 'cannon'] as WeaponId[])
      while (this.weapons.rankOf(id) < MAX_RANK) this.weapons.acquire(id, this.tank.control.yaw, animate);
  }

  private onKey(code: string): void {
    const playing = this.state.is('PLAYING');
    if (this.state.is('LEVEL_UP')) {
      const n = /^(?:Digit|Numpad)([1-3])$/.exec(code);
      if (n) this.upgradeScreen.choose(Number(n[1]) - 1);
      else if (code === 'ArrowLeft' || code === 'KeyA') this.upgradeScreen.move(-1);
      else if (code === 'ArrowRight' || code === 'KeyD') this.upgradeScreen.move(1);
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (this.benchTime >= 0) this.startRun();
      else if (playing) this.state.set('PAUSED');
      else if (this.state.is('PAUSED')) this.state.set('PLAYING');
    } else if (code === 'KeyF') this.readout.hidden = !this.readout.hidden;
    else if (code === 'KeyT') this.bench.root.classList.toggle('open');
    else if (playing && this.benchTime < 0 && this.bench.root.classList.contains('open')) {
      const n = /^(?:Digit|Numpad)([1-7])$/.exec(code);
      if (n) this.acquire(BENCH_ORDER[Number(n[1]) - 1]);
    }
  }

  private hurtTank(amount: number, x: number, z: number): void {
    if (!this.tank.hit(amount)) return;
    const c = this.tank.control;
    this.hud.flashDamage();
    this.effects.shake(0.3);
    this.effects.sparks((x + c.x) / 2, 1.2, (z + c.z) / 2, 10, 6);
    if (this.tank.health <= 0) {
      this.effects.explosion(c.x, c.z, 5);
      this.effects.explosion(c.x + 1, c.z - 1, 3);
      this.effects.shake(1);
      const boss = this.enemies.boss;
      const left = boss ? `${Math.max(1, Math.round((boss.health / boss.maxHealth) * 100))}% health left` : 'Not reached';
      this.screens.fillRunEnd(false, this.stats, this.experience.level, this.weapons, left);
      this.state.set('GAME_OVER');
    }
  }

  /* ------------------------------- loop -------------------------------- */

  run(): void {
    this.lastFrame = performance.now();
    const frame = (now: number) => {
      requestAnimationFrame(frame);
      this.frame(now);
    };
    requestAnimationFrame(frame);
  }

  private frame(now: number): void {
    const gap = Math.max(0, now - this.lastFrame);
    this.lastFrame = now;
    const start = performance.now();
    this.readController();
    this.advance(Math.min(gap / 1000, MAX_FRAME));
    this.render();
    const work = performance.now() - start;
    if (gap > 0) this.fps += (1000 / gap - this.fps) * 0.05;
    this.workMs += (work - this.workMs) * 0.05;

    if (this.benchTime >= BENCHMARK.warmup) {
      this.recorder.push(gap, work);
      this.benchEnemies += this.enemies.count;
    }
    if (this.benchTime >= BENCHMARK.warmup + BENCHMARK.duration) this.finishBenchmark();
    this.updateReadout(gap / 1000);
  }

  /** Moves the game forward by `dt` seconds of real time. */
  advance(dt: number): void {
    if (this.state.is('PLAYING')) {
      const steps = Math.max(1, Math.ceil(dt / MAX_STEP - 1e-6));
      for (let i = 0; i < steps && this.state.is('PLAYING'); i++) this.step(dt / steps);
      this.drawEnemies();
      if (this.benchTime >= 0) {
        const before = this.benchTime;
        this.benchTime += dt;
        if (before < BENCHMARK.warmup && this.benchTime >= BENCHMARK.warmup) this.recorder.start();
      }
    } else if (this.state.is('BOSS_INTRO')) this.updateBossIntro(dt);
    else if (this.state.is('MENU') || this.state.is('GAME_OVER') || this.state.is('VICTORY')) {
      // The world holds still, but smoke and sparks finish.
      this.effects.update(dt);
      if (this.state.is('MENU')) this.weapons.update(this.weaponContext, dt);
    }
    const c = this.tank.control;
    this.rig.update(dt, c.x, c.z, c.vx, c.vz, this.effects.trauma, this.state.is('MENU'));
    this.hud.update(dt, this.stats, this.tank, this.weapons, this.experience, this.enemies.boss);
    this.bench.update(this.weapons);
  }

  private readController(): void {
    const pad = this.controller;
    pad.poll();
    if (this.state.is('LEVEL_UP')) {
      if (pad.step) this.upgradeScreen.move(pad.step);
      if (pad.aPressed) this.upgradeScreen.confirm();
      pad.aPressed = false;
    } else if (this.state.is('BOSS_INTRO')) pad.aPressed = false;
    else if (pad.startPressed) this.onKey('Escape');
    else if (pad.aPressed && !this.state.is('PLAYING')) {
      this.screens.pressPrimary();
      // That press chose a button, so it must not also dash.
      pad.aPressed = false;
    }
  }

  private readDrive(): DriveInput {
    const d = this.drive;
    if (this.benchTime >= 0) {
      // The test drives a wide circle, so every run measures the same thing.
      d.forward = 1;
      d.right = 0.35;
      d.dash = false;
      this.tank.steering = 'tank';
    } else if (this.controller.driving) {
      // Pushing a stick where you want to go suits arcade steering.
      this.tank.steering = 'arcade';
      d.forward = this.controller.forward;
      d.right = this.controller.right;
    } else {
      this.tank.steering = 'tank';
      d.forward = this.input.forward;
      d.right = this.input.right;
    }
    if (this.benchTime < 0) {
      const key = this.input.takeDash();
      d.dash = key || this.controller.aPressed;
      this.controller.aPressed = false;
    }
    return d;
  }

  private step(dt: number): void {
    const c = this.tank.control;
    this.stats.time += dt;
    this.tank.update(this.readDrive(), dt);
    this.wallNotice -= dt;
    if (c.atWall && this.wallNotice <= 0) {
      this.wallNotice = 4;
      this.hud.message('Edge of the battlefield');
    }
    this.director.update(this.stats.time);
    this.spawner.update(dt, c.x, c.z);
    this.enemies.update(dt, c);
    if (!this.state.is('PLAYING')) return;
    if (this.enemies.shoveX || this.enemies.shoveZ) {
      this.collision.pushOut(c.x + this.enemies.shoveX, c.z + this.enemies.shoveZ, PLAYER.bodyRadius);
      this.collision.clampToArena(PLAYER.bodyRadius);
      c.x = this.collision.x;
      c.z = this.collision.z;
    }
    this.weaponContext.hullYaw = c.yaw;
    this.weaponContext.speedRatio = Math.abs(c.speed) / PLAYER.maxForwardSpeed;
    this.weapons.update(this.weaponContext, dt);
    this.projectiles.update(dt);
    if (this.clearField) {
      // Outside the damage call that killed the boss, so nothing nests.
      this.clearField = false;
      this.enemies.destroyAll();
    }
    this.pickups.update(dt, c.x, c.z);
    this.effects.update(dt);
    // No events or choices during the performance test: every run must match.
    if (this.benchTime >= 0) return;
    if (this.bossKilled) {
      if ((this.sceneTimer -= dt) <= 0) this.win();
      return;
    }
    this.updateSchedule();
    if (this.experience.pending > 0 && this.state.is('PLAYING')) this.openLevelUp();
  }

  /* ------------------------------ set pieces ----------------------------- */

  private updateSchedule(): void {
    const t = this.stats.time;
    if (!this.bossCalled && t >= RUN.bossSpawnTime) {
      this.startBossIntro();
      return;
    }
    // Skipping time in the test bench must not bring every missed elite at once.
    let due = false;
    while (this.nextElite < ELITE_TIMES.length && t >= ELITE_TIMES[this.nextElite]) {
      this.nextElite++;
      due = !this.bossCalled;
    }
    if (due) this.callElite();
    if (!this.assaultCalled && t >= RUN.finalAssaultTime) {
      this.assaultCalled = true;
      if (!this.bossCalled) this.hud.message('Final assault', 4);
    }
  }

  private callElite(): void {
    const c = this.tank.control;
    if (this.spawner.summon('elite', c.x, c.z)) this.hud.message(`${ENEMIES.elite.name} approaching. Leave the red lane when it charges`, 4);
  }

  private startBossIntro(): void {
    const c = this.tank.control;
    const boss = this.spawner.summon('boss', c.x, c.z);
    if (!boss) return; // No free spot this frame. The next one tries again.
    this.bossCalled = true;
    this.director.bossFight = true;
    this.enemies.shots.clear();
    this.sceneTimer = RUN.bossIntro;
    this.rig.spotlight = { x: boss.x, z: boss.z };
    this.tank.repair(this.tank.stats.maxHealth * BOSS.repair);
    this.hud.announce(boss.def.name, 'Armor repaired. Destroy it to win');
    this.state.set('BOSS_INTRO');
  }

  /** The world holds its breath while the camera shows the boss. */
  private updateBossIntro(dt: number): void {
    const boss = this.enemies.boss;
    this.sceneTimer -= dt;
    this.effects.update(dt);
    if (boss) {
      boss.phase += dt * 3;
      boss.warn = 0.5 + 0.5 * Math.sin(this.sceneTimer * 6);
      if (Math.random() < dt * 14) this.effects.puff(boss.x + (Math.random() - 0.5) * 2, 5.4, boss.z + 1.5, 0.8, 0.5, true);
      if (this.sceneTimer < RUN.bossIntro - 0.9) this.effects.shake(dt * 2.4);
    }
    this.drawEnemies();
    // Look back at the tank before handing over control.
    if (this.sceneTimer < 0.7) this.rig.spotlight = null;
    if (this.sceneTimer > 0) return;
    this.hud.announce(null);
    this.tank.shield = 1.2;
    this.state.set('PLAYING');
  }

  private onBossKilled(x: number, z: number): void {
    this.bossKilled = true;
    this.director.bossFight = false;
    this.spawner.enabled = false;
    this.sceneTimer = 2.8;
    this.tank.shield = 10;
    for (let i = 0; i < 7; i++) this.effects.explosion(x + (Math.random() - 0.5) * 7, z + (Math.random() - 0.5) * 7, 2.5 + Math.random() * 3, 1.5);
    this.effects.ring(x, z, 4, 60, 1.1, 1, [1, 0.85, 0.42]);
    this.effects.shake(1);
    this.clearField = true;
  }

  private win(): void {
    this.screens.fillRunEnd(true, this.stats, this.experience.level, this.weapons, 'Destroyed');
    this.state.set('VICTORY');
  }

  /** Large rewards scatter as several shards. */
  private dropXp(x: number, z: number, xp: number): void {
    const shards = xp > 5 ? 5 : 1;
    for (let i = 0; i < shards; i++) {
      const a = (i / shards) * Math.PI * 2;
      const r = shards > 1 ? 1.4 : 0;
      this.pickups.drop(x + Math.cos(a) * r, z + Math.sin(a) * r, xp / shards);
    }
  }

  private drawEnemies(): void {
    this.enemyRenderer.sync(this.enemies.list, this.enemies.count);
    this.healthBars.sync(this.enemies.list, this.enemies.count);
  }

  render(): void {
    const c = this.tank.control;
    // Move the shadow map in whole texels, or shadow edges shimmer.
    const texel = 68 / 2048;
    const x = Math.round(c.x / texel) * texel;
    const z = Math.round(c.z / texel) * texel;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x, 0, z).add(SUN);
    this.renderer.render(this.scene, this.rig.camera);
  }

  private updateReadout(dt: number): void {
    this.readoutTimer -= dt;
    if (this.readout.hidden || this.readoutTimer > 0) return;
    this.readoutTimer = 0.25;
    const r = this.renderer.info.render;
    this.readout.textContent = [
      `FPS          ${this.fps.toFixed(0)}`,
      `CPU work     ${this.workMs.toFixed(1)} ms`,
      `Enemies      ${this.enemies.count}`,
      `Projectiles  ${this.projectiles.count}`,
      `Effects      ${this.effects.activeCount}`,
      `XP shards    ${this.pickups.count}`,
      `Draw calls   ${r.calls}`,
      `Triangles    ${Math.round(r.triangles / 1000)}k`,
    ].join('\n');
  }
}
