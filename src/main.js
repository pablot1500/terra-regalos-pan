// Terrari Pancha — loop principal y estado del juego.
import {
  TILE, SURFACE, WORLD_W, WORLD_H, DEFAULT_SEED, UPGRADES, ITEMS, GIFTS, HP_MAX,
  DEATH_MONEY_PENALTY, ENDING_TEXT, CHARACTERS, BRUSH_R, SUPPLIES, TORCH, DIG,
  CORE_ROW, BOTTOM_ROW,
  JET_MODE, JET_HOVER, EAGLETS, LAVA, showM,
} from './config.js';
import { initTiles, T } from './tiles.js';
import { hash2 } from './rng.js';
import { initSprites, drawChest, drawGiftBox, drawTorch, DOG } from './sprites.js';
import { World, rowForDepth } from './world.js';
import { Structures, DOG_POS, PATIO, TRAILER_X, TRAILER_H, DIG_ZONE } from './structures.js';
import { Background } from './background.js';
import { CoreBackdrop } from './core.js';
import { Lighting } from './lighting.js';
import { Particles, Pickups, FloatTexts } from './entities.js';
import { Player } from './player.js';
import { Popi } from './popi.js';
import { Scene } from './scene.js';
import { introScript, popiScript, carlosScript, eagletScript, carlosGunScript, lavaScript } from './intro.js';
import { Eaglets } from './eaglets.js';
import { playChestOpen, stopChestOpen } from './chestopen.js';
import { hideCutin } from './cutin.js';
import { Boss, startOutro } from './boss.js';
import { BuddyAI } from './buddy.js';
import { Chatter } from './chatter.js';
import { Net } from './net.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { INTRO_ZONE, MENU_ZONE } from './music.js';
import { UI } from './ui.js';
import { store } from './save.js';
import { fmtMoney, clamp } from './util.js';

const STEP = 1 / 120;

// qué materiales destellan y con qué probabilidad por bloque
const GLINT = {
  [T.GRANITE]: { p: 0.1, col: '#ffd6e6' },
  [T.BASALT]: { p: 0.14, col: '#9fc3ff' },
  [T.ABYSS]: { p: 0.24, col: '#c9a6ff' },
  [T.CRYSTAL]: { p: 0.35, col: '#ff9ccc' },
  [T.OBSIDIAN]: { p: 0.12, col: '#ff8a3d' },
};

function computeStats(u) {
  const v = (id) => UPGRADES.find((x) => x.id === id).levels[u[id]][0];
  return {
    power: v('pala').p,
    brush: v('pala').b,
    brushR: BRUSH_R[v('pala').b],
    energyMax: Number.isFinite(v('bateria')) ? v('bateria') : 1000,
    infEnergy: !Number.isFinite(v('bateria')),
    armor: v('armadura').a,
    lavaResist: v('armadura').lava / 100,
    eagletArmor: v('armadura').ag || 0,
    jetSpeed: v('motor').s,
    jetCost: v('motor').e,
    glide: v('motor').g,
    hover: JET_MODE === 'hover' ? 0 : v('motor').h || 0, // modo vuelo con E (solo en el jetpack clásico)
    jet: JET_HOVER[u.motor] || JET_HOVER[0],          // jetpack nuevo: velocidades y manejo del nivel
    lightR: v('casco').l,
    torchR: v('casco').t,
    reach: DIG.reachMult * (1 + DIG.reachPerUpgrade * (u.pala + v('pala').b)),
    gunRate: v('pistola').r,   // pistola de agua: tiros por segundo
    gunCost: v('pistola').e,   // y energía por tiro
  };
}

const SPLASH_UP = 380; // cuánto más arriba que el título está la cámara antes de la intro

class Game {
  constructor(boot = {}) {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    initTiles();
    initSprites();
    this.audio = new Audio();
    this.input = new Input(this.canvas);
    this.input.onAnyInput = () => this.audio.unlock();
    this.bg = new Background();
    this.coreBg = new CoreBackdrop();
    this.structs = new Structures();
    this.lighting = new Lighting();
    this.particles = new Particles();
    this.pickups = new Pickups(this);
    this.texts = new FloatTexts();
    this.lights = [];
    this.time = 0;
    this.shakeT = 0; this.shakeA = 0;
    this.toastTimes = {};
    this.zoom = 1;
    this.state = 'splash'; // splash → intro → title → descend (la cámara baja del cielo) → play (con 'scene' para las escenas del juego)
    this.scene = null;
    try { this.charId = localStorage.getItem('terra-regalos-pan:char') || 'pancha'; } catch { this.charId = 'pancha'; }
    this.charId = { el: 'pablo', ella: 'pancha' }[this.charId] || this.charId; // nombres viejos de los personajes
    if (!CHARACTERS[this.charId]) this.charId = 'pancha';
    // modo de a dos: el otro personaje acompaña manejado por la IA (buddy.js)
    try { this.duo = localStorage.getItem('terra-regalos-pan:duo') !== '0'; } catch { this.duo = true; }
    this.chatter = new Chatter(this);
    this.net = new Net(this); // jugar online de a dos (net.js)
    this.faintSeq = 0; // para poder cortar un desmayo a mitad de camino (si arranca una escena online)
    this.savedData = null;
    this.freshGame();
    this.ui = new UI(this);
    this.resize();
    this.cam = this.titleCam();
    this.cam.y -= SPLASH_UP; // arranca en la pantalla del botón, bien arriba en el cielo
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    document.addEventListener('visibilitychange', () => { this.audio.sleep(document.hidden); if (document.hidden) { this.save(); if (this.state === 'play') this.pause(); } });
    window.addEventListener('pagehide', () => this.save());
    store.load().then((d) => {
      this.savedData = d && (d.v === 1 || d.v === 2) ? d : null;
      this.ui.updateTitle();
      // al recibir una versión nueva en vivo, retomar la partida donde estaba
      if (boot.resume && this.savedData) { this.ui.show('screen-splash', false); this.continueGame(); }
    });
    this.acc = 0;
    this.lastTs = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ------------------------------------------------------------
  //  Partida
  // ------------------------------------------------------------
  freshGame(seed = DEFAULT_SEED) {
    this.seed = seed;
    this.world = new World(seed);
    this.money = 0;
    this.upgrades = Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));
    this.stats = computeStats(this.upgrades);
    this.openedGifts = [];
    this.counters = { tiles: 0, deaths: 0, playTime: 0, best: 0, earned: 0 };
    this.tips = {};
    this.chatter.idx = 0;
    this.chatter.remoteState = null;
    this.guestWorld = false; // true: es la partida del anfitrión (no se guarda en este dispositivo)
    this.eagletsDue = false; // online: acaban de abrir el primer regalo y falta la escena de las aguilitas
    this.inv = { torch: 0 };
    this.torches = [];
    this.popi = null;
    this.kitGiven = false; // la pala, el jetpack y la batería: se los da Carlos la primera vez que van al taller
    this.popiMet = false; // Popi sale del arbusto grande la primera vez que pisan el cantero (después abre el taller)
    this.aguiMet = false; // después del primer regalo aparecen las aguilitas (primer encuentro con escena)
    this.gunGiven = false; // la pistola de agua: Carlos se la da cuando vuelven escapando de las aguilitas
    this.lavaMet = false;  // la primera vez que ven la lava hay una escena (y se dan cuenta de que el agua la enfría)
    this.tool = 'dig';     // herramienta en la mano: 'dig' (pala o taladro) o 'gun' (pistola de agua)
    this.eaglets = new Eaglets(this);
    this.players = [new Player(this, this.charId)];
    this.boss = new Boss(this, false);
    this.net.hookWorld(this.world);
    this.pickups.list = [];
    this.particles.list = [];
  }

  requestNewGame() {
    if (this.savedData) {
      this.ui.showMsg('¿Empezar de nuevo?', 'Ya hay una partida guardada. Si empezás una nueva, se borra el progreso.', [
        { label: 'Cancelar', cls: 'alt' },
        { label: 'Empezar de cero', cls: 'danger', onClick: () => this.startNew() },
      ]);
    } else this.startNew();
  }

  startNew() {
    this.freshGame();
    this.startPlaying();
    this.save();
    this.pendingTip = ['start', '¡Hay que bajar por la escalera al patio y empezar a cavar en el centro!'];
  }

  continueGame() {
    const d = this.savedData;
    if (!d) return this.startNew();
    this.freshGame(d.seed || DEFAULT_SEED);
    if (d.v === 2) this.world.importDug(d.dug);
    else this.world.importDugTiles(d.dug);
    this.world.importCooled(d.cooled); // la lava que enfriaron con agua (antes de la lava, que solo va donde no hay roca)
    if (d.lava) this.world.importLava(d.lava);
    this.money = d.money || 0;
    const du = d.upgrades || {};
    for (const u of UPGRADES) this.upgrades[u.id] = clamp(du[u.id] || 0, 0, u.levels.length - 1);
    // partidas viejas: la pala ancha era una mejora aparte; ahora es parte de la herramienta de cavar,
    // así que se devuelve lo que se gastó en ella
    if (du.ancho > 0) {
      const back = [0, 150, 800, 3000, 9000, 21000, 45000].slice(1, du.ancho + 1).reduce((a, b) => a + b, 0);
      this.money += back;
      this.pendingTip = ['ancho', `La pala ancha ahora es parte de la herramienta de cavar: te devolvimos ${fmtMoney(back)}`];
    }
    // partidas viejas: motor y eficiencia del jetpack eran mejoras separadas
    if (du.eficiencia) this.upgrades.motor = clamp(Math.max(du.motor || 0, du.eficiencia), 0, UPGRADES.find((u) => u.id === 'motor').levels.length - 1);
    this.stats = computeStats(this.upgrades);
    this.openedGifts = d.gifts || [];
    for (const ch of this.world.chests) if (this.openedGifts.includes(ch.id)) { ch.opened = true; ch.open = 1; }
    Object.assign(this.counters, d.counters || {});
    this.tips = d.tips || {};
    this.chatter.idx = d.chatIdx || 0;
    this.inv = { torch: (d.inv && Number.isFinite(d.inv.torch)) ? d.inv.torch : 0 };
    this.popiWith = !!d.popi;
    this.popiMet = !!d.popi || !!d.popiMet;
    // partidas de antes de la escena de Carlos: si ya tenían algo, ya tienen el equipo
    this.kitGiven = !!d.kitGiven || this.popiMet || Object.values(this.upgrades).some((v) => v > 0) || (this.counters.best || 0) > 20;
    this.aguiMet = !!d.aguiMet;
    this.gunGiven = !!d.gunGiven;
    this.lavaMet = !!d.lavaMet;
    this.tool = this.gunGiven && d.tool === 'gun' ? 'gun' : 'dig';
    this.boss = new Boss(this, !!d.bossDone, d.bossLosses || 0);
    this.torches = Array.isArray(d.torches)
      ? d.torches.filter((t) => t && Number.isFinite(t.x) && Number.isFinite(t.y)).map((t) => ({ x: t.x, y: t.y, seed: Number.isFinite(t.seed) ? t.seed : Math.random() * 10 }))
      : [];
    // antorchas que hayan quedado en el cielo o en la superficie: se devuelven al inventario
    const sky = this.torches.filter((t) => t.y < (SURFACE + 1) * TILE).length;
    if (sky) { this.torches = this.torches.filter((t) => t.y >= (SURFACE + 1) * TILE); this.inv.torch += sky; }
    const p = new Player(this, this.charId);
    this.players = [p];
    if (d.player) {
      const { x, y, hp, energy } = d.player;
      if (Number.isFinite(x) && Number.isFinite(y) && !p.collides(x, y)) { p.x = x; p.y = y; p.peakY = y; }
      if (Number.isFinite(hp)) p.hp = clamp(hp, 1, HP_MAX);
      if (Number.isFinite(energy)) p.energy = clamp(energy, 0, this.stats.energyMax);
    }
    this.startPlaying();
  }

  /** agrega o saca al compañero según el modo de a dos */
  syncBuddy() {
    const p = this.players[0];
    this.players = [p];
    if (this.net.remote) this.players.push(this.net.remote); // online: el otro es una persona
    else if (this.duo) this.players.push(this.makeBuddy());
    this.chatter.reset(p);
  }

  /** compañero manejado por la compu, al lado del personaje */
  makeBuddy() {
    const p = this.players[0];
    const ai = new BuddyAI(this);
    const b = new Player(this, p.char === 'pablo' ? 'pancha' : 'pablo', ai);
    ai.p = b;
    ai.place(p);
    ai.active = true;
    return b;
  }

  setDuo(on) {
    this.duo = on;
    try { localStorage.setItem('terra-regalos-pan:duo', on ? '1' : '0'); } catch { /* nada */ }
    if (!['splash', 'title', 'intro', 'descend'].includes(this.state)) {
      const had = this.players[1];
      this.syncBuddy();
      if (had) had.ai.poof();
      else if (this.players[1]) this.players[1].ai.poof();
    }
  }

  startPlaying() {
    const fromTitle = this.state === 'title';
    this.popi = this.popiWith ? new Popi(this) : null;
    this.popiWith = false;
    this.saveTimer = 0;
    this.syncBuddy();
    const p = this.players[0];
    const tx = p.cx - this.vw / 2, ty = p.cy - this.vh / 2;
    if (fromTitle) {
      // desde el título la cámara baja del cielo hasta donde está el personaje
      this.state = 'descend';
      this.ui.show('screen-title', false);
      const dist = Math.hypot(tx - this.cam.x, ty - this.cam.y);
      this.descend = { t: 0, dur: clamp(1.6 + dist / 900, 2.2, 4.5), x0: this.cam.x, y0: this.cam.y, x1: tx, y1: ty };
      return;
    }
    this.state = 'play';
    this.ui.setPlaying(true);
    this.cam.x = tx;
    this.cam.y = ty;
    if (this.pendingTip) { this.tip(...this.pendingTip); this.pendingTip = null; }
  }

  // ------------------------------------------------------------
  //  Intro y título
  // ------------------------------------------------------------
  /** posición de la cámara para la pantalla de título: arriba, en el cielo */
  titleCam() {
    const vw = this.vw || 400, vh = this.vh || 240;
    return { x: 26 * TILE - vw / 2, y: (SURFACE - 17) * TILE - vh };
  }

  startIntro() {
    if (this.state !== 'splash') return;
    this.introMusic = INTRO_ZONE;
    this.audio.setScene(INTRO_ZONE); // antes de prender el audio, así arranca directo con la de la intro
    this.audio.unlock();
    // el botón se desvanece mientras la cámara empieza a bajar
    const sp = document.getElementById('screen-splash');
    sp.classList.add('leaving');
    setTimeout(() => { this.ui.show('screen-splash', false); sp.classList.remove('leaving'); }, 950);
    this.ui.show('screen-title', false);
    this.ui.setIntro(true);
    this.state = 'intro';
    this.scene = new Scene(this, introScript, {
      onSkip: () => { const tc = this.titleCam(); this.cam.x = tc.x; this.cam.y = tc.y; this.structs.gateOpen = 0; this.structs.trailerOpen = 1; },
      onEnd: () => this.endIntro(),
    });
  }

  /** escena dentro del juego (charla con Aguilus, final): congela el juego y muestra los diálogos */
  startScene(script, { onEnd = null, onSkip = null } = {}) {
    if (this.net.linked) this.closeMenus(); // la pudo arrancar el otro mientras acá había un menú abierto
    this.state = 'scene';
    this.audio.jet(false);
    this.input.releaseLatch();
    this.ui.setPrompt(null);
    this.ui.show('hud', false);
    this.ui.show('touch', false);
    this.ui.setIntro(true, 'Saltar ▸▸');
    this.scene = new Scene(this, script, {
      onSkip,
      onEnd: (skipped, sc) => {
        // si saltearon la escena en medio de un primer plano, del cofre o del cartel del regalo
        hideCutin(); stopChestOpen(); this.ui.show('sunset', false);
        if (this.ui.giftCb) { this.ui.giftCb = null; this.ui.show('screen-gift', false); }
        this.scene = null;
        this.ui.setIntro(false);
        this.ui.show('hud', true);
        this.ui.show('touch', this.ui.isTouch);
        this.state = 'play';
        if (onEnd) onEnd(skipped, sc);
        // modo prueba de una escena suelta: al terminar, de vuelta a la partida
        if (this.demo && this.demoAuto && !this.scene) setTimeout(() => { if (this.demo && !this.scene) this.exitDemo(); }, 0);
      },
    });
  }

  /** online: cierra lo que haya abierto (menús, cartel del regalo, desmayo) porque arranca una escena para los dos */
  closeMenus() {
    for (const id of ['screen-shop', 'screen-pause', 'screen-settings', 'screen-controls', 'screen-songs', 'screen-sfx', 'screen-scenes', 'screen-online']) this.ui.show(id, false);
    if (this.audio.music) this.audio.music.release();
    if (this.state === 'faint') {
      // estaba desmayado: se despierta en casa (si la escena es la de Aguilus, después aparece en la plataforma)
      const p = this.players[0];
      this.faintSeq++;
      this.ui.show('screen-msg', false);
      this.ui.fade(false);
      p.spawn();
      p.hp = HP_MAX; p.energy = this.stats.energyMax;
    }
    if (this.cine) {
      const ch = this.cine.ch;
      this.cine = null;
      ch.opened = true; ch.open = 1;
      if (!this.openedGifts.includes(ch.id)) this.openedGifts.push(ch.id);
      stopChestOpen();
      this.ui.show('screen-gift', false);
    }
  }

  /**
   * ¿están cerca? (los dos se ven al mismo tiempo en la pantalla de cada uno). Con `m` > 1 la distancia es más amplia.
   * Online se usa la pantalla más chica de las dos; jugando solo siempre vale el compañero bot.
   */
  together(m = 1, a = this.players[0], b = this.net.remote) {
    if (!a || !b) return true;
    const view = this.net.remote && this.net.remote.view;
    const vw = Math.min(this.vw, view ? view[0] : this.vw), vh = Math.min(this.vh, view ? view[1] : this.vh);
    return Math.abs(a.cx - b.cx) < (vw / 2 - 4) * m && Math.abs(a.cy - b.cy) < (vh / 2 - 8) * m;
  }

  /** online: una escena con charla entre los dos espera a que estén juntos y a que el otro no esté mirando un cartel */
  sceneReady() {
    const r = this.net.remote;
    if (!this.net.isHost || !r) return true;
    return !r.dead && this.together() && (!r.busy || r.busyT > 25);
  }

  // ------------------------------------------------------------
  //  Configuración → Escenas: ver cualquier escena sin tocar la partida
  // ------------------------------------------------------------
  /**
   * Guarda la partida, y mientras dura la prueba no se guarda nada; al volver (botón "Volver a mi partida",
   * o solo al terminar la escena) se carga otra vez la partida tal como estaba.
   */
  startDemo(kind) {
    if (this.net.role) { this.toast('Las escenas se pueden ver solo jugando sin conexión', null, 'warn'); return; }
    if (this.demo) this.exitDemo(true);
    for (const id of ['screen-settings', 'screen-pause', 'screen-controls', 'screen-songs', 'screen-sfx', 'screen-scenes']) this.ui.show(id, false);
    if (this.state === 'paused') this.resume();
    if (['play', 'shop', 'gift'].includes(this.state)) this.save();
    this.demoSave = this.savedData ? JSON.parse(JSON.stringify(this.savedData)) : null;
    this.demo = true;
    this.demoAuto = false;
    if (this.state === 'title' || this.state === 'splash' || this.state === 'intro' || this.state === 'descend') {
      if (this.scene && this.state === 'intro') this.endIntro();
      this.state = 'title-done';
      if (this.savedData) this.continueGame(); else this.startNew();
    }
    if (this.state === 'shop') this.closeShop();
    if (this.state !== 'play') { this.exitDemo(true); return; }
    this.ui.show('demo-bar', true);
    const p = this.players[0], GY = SURFACE * TILE;
    const put = (x, fy) => {
      p.x = x - p.w / 2; p.y = fy - p.h; p.vx = 0; p.vy = 0; p.peakY = p.y;
      p.hovering = false; p.digging = false; p.dead = false; p.downed = false; p.hp = HP_MAX;
      for (const pl of this.players) if (pl.ai) pl.ai.place(p, true);
    };
    const stay = 'Tocá "Volver a mi partida" cuando quieras seguir donde estabas';
    switch (kind) {
      case 'carlos': // la primera vez en la ventanita: el equipo de Carlos
        put(TRAILER_X + 22, GY); this.demoAuto = true; this.startCarlosScene(p); break;
      case 'popi': // Popi sale del arbusto
        this.popi = null; put((DIG_ZONE.c0 + 3) * TILE, GY); this.demoAuto = true; this.startPopiScene(p); break;
      case 'gift1': case 'gift2': { // la apertura del cofre y el cartel del regalo
        const gift = GIFTS.find((gf) => gf.id === (kind === 'gift1' ? 1 : 2));
        this.state = 'gift';
        playChestOpen(this.audio, () => { this.ui.giftCb = () => this.exitDemo(); this.ui.showGift(gift); });
        break;
      }
      case 'eaglets':
        if (!this.openedGifts.includes(1)) this.openedGifts.push(1);
        this.replayEaglets(); this.toast(stay, null, 'good'); break;
      case 'gun': // Carlos les da la pistola de agua
        put(TRAILER_X + 22, GY); this.demoAuto = true; this.startGunScene(p); break;
      case 'lava':
        this.replayLava(); this.toast(stay, null, 'good'); break;
      case 'bossIntro': case 'fight': case 'bossEnd': {
        this.kitGiven = true; this.gunGiven = true;
        if (this.boss) this.boss.releaseBot();
        const B = this.boss = new Boss(this, false);
        B.demoStop = kind;
        put(B.homeX - 80, B.floorY);
        this.cam.x = p.cx - this.vw / 2; this.cam.y = p.cy - this.vh / 2;
        if (kind === 'fight') B.startFight({ actors: { aguilus: { x: B.homeX } } }, p);
        else if (kind === 'bossEnd') { B.state = 'fight'; B.x = B.homeX - 30; B.y = B.floorY - 80; B.defeat(p); }
        // bossIntro: la escena arranca sola al pisar la plataforma
        break;
      }
      case 'outro':
        startOutro(this, (skipped) => { if (skipped) this.exitDemo(); else this.endingToTitle(); }); break;
      default: this.exitDemo(true);
    }
  }

  /** termina la prueba: vuelve a cargar la partida tal como estaba */
  exitDemo(quiet = false) {
    if (!this.demo) return;
    this.demo = false; this.demoAuto = false;
    const fromSky = this.state === 'title'; // venía de ver el final: baja del cielo como con "Continuar"
    document.getElementById('screen-title').inert = false;
    this.ui.show('demo-bar', false);
    hideCutin(); stopChestOpen(); this.ui.show('sunset', false); this.ui.fade(false);
    this.ui.giftCb = null;
    for (const id of ['screen-gift', 'screen-msg', 'screen-pause']) this.ui.show(id, false);
    if (this.scene) { this.scene = null; this.ui.setIntro(false); this.ui.show('hud', true); this.ui.show('touch', this.ui.isTouch); }
    if (this.boss) this.boss.releaseBot();
    this.ui.setBossBar(null);
    this.audio.jet(false);
    const d = this.demoSave;
    this.demoSave = null;
    if (d) {
      this.savedData = d;
      store.save(d);
      this.state = fromSky ? 'title' : 'title-done';
      this.continueGame();
      if (!quiet) this.toast('De vuelta en tu partida, donde estabas', null, 'good');
    } else {
      // no había partida: al título
      this.savedData = null;
      store.clear();
      this.freshGame();
      this.state = 'title';
      this.ui.setPlaying(false);
      this.ui.updateTitle();
    }
  }

  /** primera vez en la ventanita: Carlos les da la pala, el jetpack y la batería */
  startCarlosScene(p) {
    p.vx = 0; p.digging = false;
    this.startScene((sc) => carlosScript(sc, p), {
      onSkip: () => { this.kitGiven = true; },
      onEnd: () => { this.kitGiven = true; this.save(); },
    });
  }

  /** pala/taladro ↔ pistola de agua */
  switchTool() {
    if (!this.gunGiven) return;
    this.tool = this.tool === 'gun' ? 'dig' : 'gun';
    this.audio.play(this.tool === 'gun' ? 'pump' : 'ui'); // (sin cartel: alcanza con el sonido y la herramienta en la mano)
  }

  /**
   * Configuración → "Ver otra vez la escena de las aguilitas": lleva al primer cofre y repite la escena, sin tocar
   * lo cavado ni lo comprado (solo abre lugar junto al cofre y un túnel para escapar). Después salen aguilitas
   * inmunes al agua y hay que escapar para arriba, como la primera vez.
   */
  replayEaglets() {
    if (this.net.role) { this.toast('La escena se puede repetir solo jugando sin conexión', null, 'warn'); return; }
    if (this.state === 'title' || this.state === 'splash') {
      if (!this.savedData) { this.toast('Primero empezá una partida', null, 'warn'); return; }
      if (!(this.savedData.gifts || []).includes(1)) { this.toast('Primero abrí el primer regalo', null, 'warn'); return; }
      this.state = 'title-done'; // sin la bajada de cámara del título: directo a la escena
      this.continueGame();
    }
    for (const id of ['screen-settings', 'screen-pause', 'screen-controls', 'screen-songs', 'screen-sfx']) this.ui.show(id, false);
    if (this.state === 'paused') this.resume();
    if (this.state !== 'play') return;
    if (!this.openedGifts.includes(1)) { this.toast('Primero abrí el primer regalo', null, 'warn'); return; }
    const ch = this.world.chests.find((c) => c.id === 1);
    if (!ch) return;
    const p = this.players[0], W = this.world;
    const x = ch.c * TILE, floor = ch.r * TILE;
    // lugar al lado del cofre y un túnel hasta un poco arriba del techo de las aguilitas, para poder escapar
    W.clearBox(x - 22, floor - 26, x + 14, floor - 1);
    W.clearBox(x - 22, rowForDepth(EAGLETS.ceil - 14) * TILE, x - 6, floor - 1);
    p.x = x - 17; p.y = floor - p.h; p.vx = 0; p.vy = 0; p.peakY = p.y;
    p.hovering = false; p.dead = false; p.digging = false;
    p.energy = Math.max(p.energy, this.stats.energyMax * 0.6);
    for (const pl of this.players) if (pl.ai) pl.ai.place(p, true);
    this.eaglets.clear();
    this.startEagletScene(p, { immune: true });
  }

  /**
   * Configuración → "Ver otra vez la escena de la lava": lleva al personaje a mirar el charco de lava más cercano
   * y repite la escena, sin tocar lo cavado ni lo comprado.
   */
  replayLava() {
    if (this.net.role) { this.toast('La escena se puede repetir solo jugando sin conexión', null, 'warn'); return; }
    if (this.state === 'title' || this.state === 'splash') {
      if (!this.savedData) { this.toast('Primero empezá una partida', null, 'warn'); return; }
      this.state = 'title-done'; // sin la bajada de cámara del título: directo a la escena
      this.continueGame();
    }
    for (const id of ['screen-settings', 'screen-pause', 'screen-controls', 'screen-songs', 'screen-sfx']) this.ui.show(id, false);
    if (this.state === 'paused') this.resume();
    if (this.state !== 'play') return;
    const p = this.players[0];
    const v = this.world.lavaViewpoint(p.cx, Math.max(p.cy, rowForDepth(LAVA.from) * TILE));
    if (!v) { this.toast('No encontré lava para mirar', null, 'warn'); return; }
    p.x = v.x - p.w / 2; p.y = v.y - p.h; p.vx = 0; p.vy = 0; p.peakY = p.y;
    p.hovering = false; p.dead = false; p.digging = false; p.onGround = true;
    p.hp = Math.max(p.hp, HP_MAX);
    p.energy = Math.max(p.energy, this.stats.energyMax * 0.6);
    for (const pl of this.players) if (pl.ai) pl.ai.place(p, true);
    this.eaglets.clear();
    this.startLavaScene(p, v.spot);
  }

  /** daño de un picotazo de aguilita, con lo que lo baja la armadura */
  eagletDmg(base) {
    return Math.max(1, Math.round(base * (1 - (this.stats.eagletArmor || 0) / 100)));
  }

  /** después del primer regalo: aparecen las aguilitas (escena), y hay que escapar para arriba */
  startEagletScene(p, { immune = false } = {}) {
    this.aguiMet = true;
    this.eagletsDue = false;
    p.vx = 0; p.vy = 0; p.digging = false; p.hovering = false;
    // bajan una detrás de otra por el túnel que vinieron cavando: el punto libre más alto arriba del personaje
    let top = null;
    for (let y = p.cy - 12, miss = 0; y > p.cy - 220 && miss < 3; y -= 4) {
      const x = [p.cx, p.cx - 5, p.cx + 5].find((xx) => this.eaglets.free(xx, y));
      if (x === undefined) { miss++; continue; }
      miss = 0; top = { x, y };
    }
    if (!top || p.cy - top.y < 40) top = this.eaglets.findCave(p, true, true) || this.eaglets.findCave(p, true) || { x: p.cx, y: p.cy - 80 };
    const caves = [0, 1, 2].map((i) => ({ x: top.x + (i - 1) * 2, y: top.y }));
    let spots = null;
    this.startScene((sc) => eagletScript(sc, p, caves, (s) => { spots = s; }), {
      onEnd: () => {
        // las mismas aguilitas de la escena salen a perseguir (desde donde quedaron)
        const pts = spots || caves.map((c) => ({ x: c.x, y: c.y }));
        this.chaseFrom(pts, immune);
        if (this.net.isHost) this.net.send('eag', { q: pts.map((s) => [Math.round(s.x), Math.round(s.y)]) });
        this.save();
      },
    });
  }

  /** termina la escena: las aguilitas salen a perseguir desde esos puntos */
  chaseFrom(pts, immune = false) {
    for (const s of pts) this.eaglets.spawn(s.x, s.y, { nextT: 1.2 + Math.random() * 1.2, immune });
    this.eaglets.spawnT = EAGLETS.every[0];
    this.toast(`¡Escapá para arriba! Las aguilitas no suben más arriba de los ${showM(EAGLETS.ceil)} m`, null, 'warn');
  }

  /** la primera vez que ven la lava: se acercan a mirarla y se dan cuenta de que el agua la vuelve piedra */
  startLavaScene(p, spot) {
    this.lavaMet = true;
    p.vx = 0; p.vy = 0; p.digging = false; p.hovering = false;
    const done = () => {
      if (this.gunGiven) {
        this.tool = 'gun';
        this.toast(this.ui.hint('Tirale agua a la lava (click) y se vuelve roca que se puede picar · Q vuelve a la pala',
          'Tirale agua a la lava (stick derecho) y se vuelve roca que se puede picar · B vuelve a la pala',
          'Tocá la lava para tirarle agua: se vuelve roca que se puede picar · CAMBIAR vuelve a la pala'), null, 'good');
      }
      this.save();
    };
    this.startScene((sc) => lavaScript(sc, p, spot), { onEnd: done });
  }

  /** volvieron escapando de las aguilitas: Carlos les da la súper pistola de agua */
  startGunScene(p) {
    p.vx = 0; p.digging = false;
    const done = () => {
      this.gunGiven = true;
      this.tool = 'gun';
      this.toast(this.ui.hint('Q cambia entre la pala y la pistola · click para tirar agua',
        'B cambia entre la pala y la pistola · stick derecho apunta y tira agua',
        'CAMBIAR alterna pala y pistola · tocá la pantalla para tirar agua'), null, 'good');
      this.save();
    };
    this.startScene((sc) => carlosGunScript(sc, p), { onSkip: done, onEnd: (skipped) => { if (!skipped) done(); } });
  }

  /** la primera vez que pisan el cantero (ya equipados), Popi sale del arbusto y se suma a la aventura */
  startPopiScene(p) {
    this.popiMet = true;
    this.popiHiding = true; // hasta que salta del arbusto no tiene que verse el Popi que espera al lado del Gol
    p.vx = 0; p.digging = false;
    this.startScene((sc) => popiScript(sc, p), {
      onSkip: () => { this.structs.bushShake = 0; this.popiHiding = false; },
      onEnd: () => {
        this.structs.bushShake = 0;
        this.popiHiding = false;
        if (!this.popi) this.setPopi(p);
        this.toast('¡El Taller de Carlos ya está abierto para comprar mejoras!', null, 'good');
        this.save();
      },
    });
  }

  endIntro() {
    this.scene = null;
    this.audio.setScene(MENU_ZONE); // con el cartel del título suena la del menú (Patio soleado)
    this.audio.hushMusic(false); // por si se saltó la intro justo en el silencio
    this.structs.trailerOpen = 1; this.structs.gateOpen = 0;
    this.ui.setIntro(false);
    this.state = 'title';
    this.ui.setPlaying(false);
    this.ui.updateTitle();
  }

  serialize() {
    const p = this.players[0];
    return {
      v: 2,
      seed: this.seed,
      money: Math.floor(this.money),
      upgrades: this.upgrades,
      gifts: this.openedGifts,
      dug: this.world.exportDug(),
      lava: this.world.exportLava(),
      cooled: this.world.exportCooled(),
      counters: this.counters,
      tips: this.tips,
      chatIdx: this.chatter.idx,
      inv: this.inv,
      torches: this.torches.map((t) => ({ x: t.x, y: t.y, seed: t.seed })),
      popi: !!this.popi && this.popi.owner === this.players[0],
      popiMet: !!this.popiMet,
      kitGiven: !!this.kitGiven,
      aguiMet: !!this.aguiMet,
      gunGiven: !!this.gunGiven,
      lavaMet: !!this.lavaMet,
      tool: this.tool,
      bossDone: !!(this.boss && this.boss.state === 'done'),
      bossLosses: this.boss ? this.boss.losses : 0,
      player: p ? { char: p.char, x: p.x, y: p.y, hp: p.hp, energy: p.energy } : null,
      savedAt: Date.now(),
    };
  }

  save() {
    if (this.demo) return; // viendo una escena de prueba: no se toca la partida
    if (!['play', 'shop', 'paused', 'gift'].includes(this.state) || this.net.isGuest || this.guestWorld) return;
    const d = this.serialize();
    this.savedData = d;
    store.save(d);
  }

  /**
   * después del final (la cámara ya subió al cielo): de vuelta al menú principal, como para jugar otra vez.
   * En Configuración → Escenas se ve el título igual, pero sin poder tocarlo: "Volver a mi partida" baja a la partida.
   */
  endingToTitle() {
    if (!this.demo) { this.toTitle(); return; }
    this.audio.jet(false);
    this.state = 'title';
    document.getElementById('screen-title').inert = true;
    this.ui.setPlaying(false);
    this.ui.updateTitle();
  }

  toTitle() {
    this.save();
    if (this.net.role) this.net.leave();
    this.audio.jet(false);
    this.ui.show('screen-pause', false);
    this.state = 'title';
    this.ui.setPlaying(false);
    this.ui.updateTitle();
  }

  confirmReset() {
    this.ui.show('screen-pause', false);
    this.ui.showMsg('¿Borrar la partida?', 'Se pierde todo: la plata, las mejoras y el pozo. No se puede deshacer.', [
      { label: 'Cancelar', cls: 'alt', onClick: () => this.ui.show('screen-pause', true) },
      {
        label: 'Borrar', cls: 'danger', onClick: async () => {
          await store.clear();
          this.savedData = null;
          this.freshGame();
          this.state = 'title';
          this.ui.setPlaying(false);
          this.ui.updateTitle();
        },
      },
    ]);
  }

  pause() {
    if (this.state !== 'play') return;
    this.state = 'paused';
    this.audio.jet(false);
    this.ui.show('screen-pause', true);
    this.ui.showRematch(!!this.boss && this.boss.state !== 'scene' && !this.boss.fighting && !this.net.isGuest); // también para probar la pelea sin jugar todo
    this.ui.show('btn-reset', !this.net.isGuest); // el invitado no toca su partida guardada
    this.save();
  }

  resume() {
    this.ui.show('screen-pause', false);
    if (this.audio.music) this.audio.music.release(); // fin del modo prueba de canciones
    this.state = 'play';
  }

  /** desde la pausa: Aguilus vuelve a esperar junto al último cofre y el jugador aparece en la plataforma del núcleo */
  rematchBoss() {
    const p = this.players[0];
    this.resume();
    if (this.boss) this.boss.releaseBot();
    this.boss = new Boss(this, false);
    p.x = this.boss.homeX - 80 - p.w / 2; p.y = this.boss.floorY - p.h;
    p.vx = 0; p.vy = 0; p.peakY = p.y; p.hp = HP_MAX; p.dead = false;
    p.hovering = false; p.digging = false; p.downed = false;
    // online: el otro también baja a la plataforma
    if (this.net.remote) this.boss.place(this.net.remote, this.boss.homeX - 100, this.boss.floorY, 1, true);
    if (this.players[1] && this.players[1].ai) this.players[1].ai.place(p);
    this.cam.x = p.cx - this.vw / 2; this.cam.y = p.cy - this.vh / 2;
    this.save();
  }

  // ------------------------------------------------------------
  //  Eventos del juego
  // ------------------------------------------------------------
  toast(msg, key, kind = 'warn') {
    const now = this.time;
    if (key && this.toastTimes[key] && now - this.toastTimes[key] < 3) return;
    if (key) this.toastTimes[key] = now;
    this.ui.toast(msg, kind);
  }

  tip(key, msg) {
    if (this.tips[key]) return;
    this.tips[key] = true;
    this.ui.toast(msg, 'good');
  }

  addText(x, y, text, color) {
    this.texts.add(x, y, text, color);
    if (this.net.linked) this.net.send('tx', { x: Math.round(x), y: Math.round(y), s: text, c: color });
  }

  /** sonido que también escucha el otro jugador online (pelea, escenas) */
  sfx(name) {
    this.audio.play(name);
    if (this.net.isHost) this.net.send('sfx', { n: name });
  }

  /** temblor de pantalla para los dos */
  shakeAll(a) {
    this.shake(a);
    if (this.net.isHost) this.net.send('sh', { a });
  }

  /** mejoras que llegan por la red (invitado) */
  applyUpgrades(up) {
    this.upgrades = { ...up };
    this.stats = computeStats(this.upgrades);
  }

  /** online: crear la sala con la partida actual (o con la guardada, si estás en el título) */
  hostOnline() {
    if (this.state === 'title' || this.state === 'splash') {
      this.ui.show('screen-online', false);
      if (this.savedData) this.continueGame(); else this.startNew();
      this.ui.show('screen-online', true);
    }
    this.net.host();
  }

  /** online: el invitado arma la partida del anfitrión */
  enterGuestGame(w) {
    this.freshGame(w.seed);
    this.guestWorld = true;
    this.world.importDug(w.dug);
    this.world.importCooled(w.cooled);
    if (w.lava) this.world.importLava(w.lava);
    this.money = w.money;
    this.applyUpgrades(w.up);
    this.inv.torch = w.inv;
    this.openedGifts = w.gifts.slice();
    for (const ch of this.world.chests) if (this.openedGifts.includes(ch.id)) { ch.opened = true; ch.open = 1; }
    this.torches = w.torches.map(([x, y, seed]) => ({ x, y, seed }));
    this.boss = new Boss(this, w.bossDone);
    const p = new Player(this, w.guestChar);
    p.x = w.at[0]; p.y = w.at[1]; p.peakY = p.y;
    this.players = [p];
    this.popi = null;
    for (const id of ['screen-title', 'screen-splash', 'screen-pause', 'screen-online', 'screen-shop']) this.ui.show(id, false);
    this.ui.setPlaying(true);
    this.state = 'play';
    this.cam.x = p.cx - this.vw / 2; this.cam.y = p.cy - this.vh / 2;
    this.chatter.reset(p);
  }

  shake(a) { this.shakeT = 0.25; this.shakeA = Math.max(this.shakeA, a); }

  collect(item, player) {
    const it = ITEMS[item];
    this.money += it.value;
    this.counters.earned += it.value;
    this.audio.play(it.sfx);
    this.addText(player.cx, player.y - 6, '+$' + it.value, it.value >= 300 ? '#8fe9ff' : it.value >= 35 ? '#9cf08a' : '#ffd34d');
    const cols = it.glow ? ['#ffffff', `rgb(${it.glow.join(',')})`] : ['#fff0a0', '#ffd34d'];
    for (let i = 0; i < 4; i++) this.particles.add({ x: player.cx, y: player.cy, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 40, life: 0.5, max: 0.5, color: cols[i % 2], star: true, grav: 60 });
    if (it.value >= 300) this.toast(`¡${it.name}! +${fmtMoney(it.value)}`, null, 'good');
    if (player.remote) {
      this.net.send('sfx', { n: it.sfx });
      if (it.value >= 300) this.net.send('toast', { m: `¡${it.name}! +${fmtMoney(it.value)}` });
    }
    this.tip('money', '¡Plata! Gastala en el Taller, la casa rodante a la derecha del patio');
  }

  buy(id) {
    if (this.net.isGuest) { this.net.send('buy', { id }); return; }
    const r = this.doBuy(id);
    if (!r) return;
    this.audio.play(r.ok ? 'buy' : 'deny');
    if (r.msg) this.ui.toast(r.msg, 'good');
  }

  /** compra una mejora (la plata y las mejoras son del equipo) */
  doBuy(id) {
    const up = UPGRADES.find((u) => u.id === id);
    if (!up || (up.unlock === 'gun' && !this.gunGiven)) return null; // la pistola se mejora recién cuando la tienen
    const lvl = this.upgrades[id];
    if (lvl >= up.levels.length - 1) return null;
    const cost = up.levels[lvl + 1][1];
    if (this.money < cost) return { ok: false };
    this.money -= cost;
    this.upgrades[id] = lvl + 1;
    this.stats = computeStats(this.upgrades);
    if (id === 'bateria') for (const p of this.players) p.energy = this.stats.energyMax;
    const newTier = up.tiers && up.tiers[lvl + 1] !== up.tiers[lvl] ? up.tiers[lvl + 1] : null;
    if (this.state === 'shop') this.ui.renderShop();
    this.save();
    return { ok: true, msg: newTier ? `¡Nuevo: ${newTier}!` : `¡${up.name} mejorada!` };
  }

  buySupply(id, n) {
    if (this.net.isGuest) { this.net.send('supply', { id, n }); return; }
    const r = this.doBuySupply(id, n);
    this.audio.play(r.ok ? 'buy' : 'deny');
    if (r.msg) this.ui.toast(r.msg, 'good');
  }

  doBuySupply(id, n) {
    const it = SUPPLIES[id];
    const cost = it.price * n;
    if (this.money < cost) return { ok: false };
    this.money -= cost;
    this.inv[id] += n;
    if (this.state === 'shop') this.ui.renderShop();
    this.save();
    return { ok: true, msg: `+${n} ${it.name.toLowerCase()}${n > 1 ? 's' : ''}` };
  }

  placeTorch(p) {
    const x = Math.round(p.cx + p.facing * 2), y = Math.round(p.y + 2);
    if (y < (SURFACE + 1) * TILE) { this.toast('Las antorchas se ponen bajo tierra', 'torchsky'); return; }
    if (this.inv.torch <= 0) { this.toast('No tenés antorchas: compralas en el Taller', 'notorch'); return; }
    if (this.torches.some((t) => Math.abs(t.x - x) < 6 && Math.abs(t.y - y) < 6)) return;
    this.audio.play('torch');
    if (this.net.isGuest) this.net.send('torch', { x, y }); // las antorchas las anota el anfitrión
    else this.addTorch(x, y);
    for (let i = 0; i < 6; i++) this.particles.add({ x, y, vx: (Math.random() - 0.5) * 30, vy: -Math.random() * 30, life: 0.5, max: 0.5, color: '#ffd34d', size: 1, grav: 40 });
  }

  /** agrega una antorcha (en el anfitrión también las que pone el invitado) */
  addTorch(x, y, fromNet = false) {
    if (this.inv.torch <= 0) return;
    if (fromNet && this.torches.some((t) => Math.abs(t.x - x) < 6 && Math.abs(t.y - y) < 6)) return;
    this.inv.torch--;
    this.torches.push({ x, y, seed: Math.random() * 10 });
    this.net.torchVer++;
    if (fromNet) this.audio.play('torch');
  }

  togglePopi() {
    if (this.net.isGuest) { this.net.send('popi'); return; } // online: el anfitrión decide
    this.setPopi(this.players[0]);
  }

  /** Popi va con quien lo pide (online, cualquiera de los dos), o vuelve al patio si ya estaba con esa persona */
  setPopi(who) {
    const say = (m, kind = 'good') => (who.remote ? this.net.send('toast', { m, k: kind }) : this.ui.toast(m, kind));
    if (this.popi) {
      if (this.popi.owner !== who) { say(`Popi está con ${CHARACTERS[this.popi.owner.char].name}`, 'warn'); return; }
      this.popi.poof();
      this.popi = null;
      say('Popi te espera en el patio');
    } else {
      this.popi = new Popi(this, who);
      this.popi.poof();
      this.sfx('bark');
      say('¡Popi se puso el casco y viene con vos!');
    }
    if (this.state === 'shop') this.ui.renderShop();
    this.save();
  }

  /** null = Popi está en el patio; 'me' = está conmigo; 'other' = está con el otro jugador (online) */
  popiState() {
    if (!this.popi) return null;
    if (this.net.isGuest) return this.popiOwner || 'other';
    return this.popi.owner === this.players[0] ? 'me' : 'other';
  }

  openShop() {
    if (this.state !== 'play') return;
    this.state = 'shop';
    this.audio.jet(false);
    this.audio.play('ui');
    this.ui.renderShop();
    this.ui.show('screen-shop', true);
  }

  closeShop() {
    this.ui.show('screen-shop', false);
    if (this.state === 'shop') this.state = 'play';
  }

  openChest(ch, player, fromNet = false) {
    if (ch.opened) return;
    // online: el cofre lo abre el anfitrión y los dos ven el regalo
    if (this.net.isGuest && !fromNet) { if (!ch.asked) { ch.asked = true; this.net.send('chest', { id: ch.id }); setTimeout(() => { ch.asked = false; }, 2000); } return; }
    if (this.state !== 'play' && !fromNet) return;
    if (fromNet && !['play', 'paused', 'shop'].includes(this.state)) { ch.opened = true; ch.open = 1; return; }
    if (this.state === 'shop') this.closeShop();
    if (this.state === 'paused') this.ui.show('screen-pause', false);
    ch.opened = true;
    if (this.net.isHost) this.net.send('chestOpen', { id: ch.id });
    this.state = 'cinematic';
    this.cine = { ch, t: 0, player };
    player.vx = 0;
    player.digging = false;
    this.audio.jet(false);
    // el cofre grande en el medio de la pantalla se abre (tac, tac, tac, destello) y atrás aparece el cartel
    playChestOpen(this.audio, () => this.revealGift());
  }

  /** después del destello: el cartel del regalo */
  revealGift() {
    const c = this.cine;
    if (!c || c.shown) return;
    c.shown = true;
    c.ch.open = 1;
    this.ui.show('screen-pause', false);
    this.state = 'gift';
    if (!this.openedGifts.includes(c.ch.id)) this.openedGifts.push(c.ch.id);
    this.ui.showGift(c.ch.gift);
    this.save();
  }

  updateCinematic(dt) {
    const c = this.cine;
    c.t += dt;
    if (c.t > 2.55) c.ch.open = 1; // (en el pozo se abre junto con el destello)
    const x = c.ch.c * TILE + 4, y = c.ch.r * TILE - 8;
    if (Math.random() < 0.6) {
      this.particles.add({ x: x + (Math.random() - 0.5) * 14, y, vx: (Math.random() - 0.5) * 30, vy: -40 - Math.random() * 50, life: 1, max: 1, color: Math.random() < 0.5 ? '#ffd34d' : '#ff9ccc', star: true, grav: 10 });
    }
    if (Math.random() < 0.15) this.particles.add({ x: x + (Math.random() - 0.5) * 20, y: y - 6, vx: 0, vy: -20, life: 1.2, max: 1.2, heart: true, grav: 0 });
    if (c.t > 6) this.revealGift(); // por las dudas (si la animación no corrió)
  }

  closeGift() {
    this.ui.show('screen-gift', false);
    const ch = this.cine && this.cine.ch;
    this.state = 'play';
    this.cine = null;
    this.save();
    // el primer regalo: ahí nomás aparecen las aguilitas de Aguilus
    if (ch && ch.gift.id === 1 && !this.aguiMet && !this.net.isGuest) {
      // online: recién cuando el otro también cerró el cartel y están juntos (la arranca el loop del juego)
      if (this.net.isHost) this.eagletsDue = true;
      else this.startEagletScene(this.players[0]);
      return;
    }
    if (ch && ch.gift.final) {
      const mins = Math.floor(this.counters.playTime / 60);
      this.state = 'paused';
      this.ui.showMsg('¡Fin! ♥', `${ENDING_TEXT}\n\nTiempo: ${mins} min · Bloques cavados: ${Math.round(this.counters.tiles)}\nPlata juntada: ${fmtMoney(this.counters.earned)}`, [
        { label: 'Seguir jugando', onClick: () => { this.state = 'play'; } },
      ]);
    } else if (this.openedGifts.length < GIFTS.length) {
      const next = GIFTS.find((g) => !this.openedGifts.includes(g.id));
      if (next) this.toast(`El próximo regalo está a ${showM(next.depth)} m`, null, 'good');
    }
  }

  faint(player, reason) {
    if (this.state !== 'play') return;
    if (this.boss && this.boss.fighting) {
      // en la pelea nadie se desmaya solo: queda tirado hasta que el otro lo levante
      this.boss.knockDown(player);
      return;
    }
    this.state = 'faint';
    const seq = ++this.faintSeq;
    player.dead = true;
    this.audio.jet(false);
    this.audio.play('faint');
    this.counters.deaths++;
    const lost = this.net.isGuest ? 0 : Math.floor(this.money * DEATH_MONEY_PENALTY);
    for (let i = 0; i < 14; i++) this.particles.add({ x: player.cx, y: player.cy, vx: (Math.random() - 0.5) * 60, vy: -Math.random() * 60, life: 0.8, max: 0.8, color: '#ffffff', star: true, grav: 40 });
    setTimeout(() => { if (seq === this.faintSeq) this.ui.fade(true); }, 400);
    setTimeout(() => {
      if (seq !== this.faintSeq) return;
      const title = reason === 'energy' ? '¡Sin energía!' : reason === 'lava' ? '¡Te quemaste!' : reason === 'eaglet' ? '¡Te picotearon!' : '¡Auch!';
      const text = (reason === 'energy'
        ? 'Te quedaste sin energía bajo tierra y te desmayaste.\nAlguien te rescató y te llevó a casa.'
        : reason === 'lava'
          ? 'Estuviste demasiado tiempo en la lava y te desmayaste.\nTe despertaste en casa.'
          : reason === 'eaglet'
            ? 'Las aguilitas te picotearon hasta dejarte tumbado.\nTe despertaste en casa.'
          : 'Te caíste demasiado fuerte y te desmayaste.\nTe despertaste en casa.')
        + (lost > 0 ? `\n\nPerdiste ${fmtMoney(lost)} en el camino.` : '');
      this.ui.showMsg(title, text, [{
        label: 'Volver a cavar',
        onClick: () => {
          this.money -= lost;
          player.spawn();
          if (this.popi) this.popi.place();
          player.hp = HP_MAX;
          player.energy = this.stats.energyMax;
          this.cam.x = player.cx - this.vw / 2;
          this.cam.y = player.cy - this.vh / 2;
          this.ui.fade(false);
          this.state = 'play';
          this.save();
        },
      }]);
    }, 1300);
  }

  // ------------------------------------------------------------
  //  Loop
  // ------------------------------------------------------------
  resize() {
    const W = window.innerWidth, H = window.innerHeight;
    const scale = Math.max(1, Math.round(Math.min(W, H) / 215));
    this.scale = scale;
    this.vw = Math.ceil(W / scale);
    this.vh = Math.ceil(H / scale);
    // el canvas va a resolución de pantalla; el arte se dibuja escalado (pixeles grandes)
    // y la cámara se puede mover de a un pixel real: scroll suave sin perder el pixel art
    this.canvas.width = this.vw * scale;
    this.canvas.height = this.vh * scale;
    this.canvas.style.width = this.vw * scale + 'px';
    this.canvas.style.height = this.vh * scale + 'px';
    this.ctx.imageSmoothingEnabled = false;
    this.input.scale = scale;
    const portrait = H > W && this.ui && this.ui.isTouch;
    document.getElementById('rotate-hint').classList.toggle('hidden', !portrait);
  }

  frame(ts) {
    const dt = Math.min(0.1, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    // la física avanza exactamente lo que duró el cuadro, en pasos chicos (máx. 1/120 s)
    // así cada cuadro dibujado muestra movimiento parejo, sea la pantalla de 60, 120 o 144 Hz
    if (dt > 0) {
      const n = Math.max(1, Math.ceil(dt / STEP));
      const h = dt / n;
      // un error suelto no tiene que congelar el juego: se anota y se sigue en el próximo cuadro
      try { for (let i = 0; i < n; i++) this.update(h); } catch (e) { this.oops(e); }
    }
    try { this.render(); } catch (e) { this.oops(e); }
    requestAnimationFrame((t) => this.frame(t));
  }

  oops(e) {
    this.oopsN = (this.oopsN || 0) + 1;
    if (this.oopsN <= 20) console.error(e);
  }

  update(dt) {
    this.time += dt;
    const inp = this.input.read(this.cam.x, this.cam.y);
    const p = this.players[0];
    if (this.input.pad.on) this.padUI(inp);
    this.ui.syncPadClass();
    // música: la de la intro (y su parte de acción), la del menú en el título, y en el juego según la profundidad
    this.audio.setScene(this.state === 'intro' ? this.introMusic : this.state === 'title' || (this.scene && this.scene.camRise) ? MENU_ZONE : null);

    // online: aunque el anfitrión esté en la pausa o en el Taller, el mundo compartido sigue andando para el otro
    if (this.net.isHost && (this.state === 'paused' || this.state === 'shop')) this.updateShared(dt);
    // y si justo está desmayado cuando el otro llega a la plataforma de Aguilus, la escena arranca igual para los dos
    else if (this.net.isHost && this.state === 'faint' && this.boss && this.boss.state === 'waiting') this.boss.update(dt);

    if (this.state === 'play') {
      if (inp.pause) this.pause();
      if (inp.torchPressed) this.placeTorch(p);
      if (inp.musicPressed) this.ui.toggleMusic();
      if (inp.sfxPressed) this.ui.toggleSfx();
      if (inp.autoPressed) this.ui.toggleAuto();
      this.counters.playTime += dt;
      const guest = this.net.isGuest; // online: lo compartido lo maneja el anfitrión
      if (!guest) this.world.updateLava(dt, this.cam.x, this.cam.y, this.vw, this.vh);
      for (const [x, y] of this.world.steam.splice(0)) {
        this.particles.add({ x, y, vx: (Math.random() - 0.5) * 14, vy: -14 - Math.random() * 16, life: 0.9, max: 0.9, color: 'rgba(120,100,100,0.55)', size: 2, grav: -20, smoke: true });
        if (Math.random() < 0.3) this.particles.add({ x, y, vx: (Math.random() - 0.5) * 30, vy: -30, life: 0.4, max: 0.4, color: '#ffd34d', size: 1, grav: 60 });
      }
      // el compañero bot se esconde durante las escenas; en la pelea con Aguilus pelea al lado
      const fight = !!(this.boss && this.boss.fighting);
      const busy = !!(this.boss && this.boss.state === 'scene');
      this.input.fightMode = fight;
      // herramienta en la mano: Q / B / CAMBIAR alterna entre la pala (o taladro) y la pistola de agua
      if (inp.toolPressed && !fight) this.switchTool();
      p.tool = this.gunGiven ? this.tool : 'dig';
      this.ui.setFightControls((fight || p.tool === 'gun') && this.ui.isTouch);
      this.ui.setToolButton(this.gunGiven && !fight, p.tool);
      for (const pl of this.players) {
        if (pl.remote) { this.net.stepPuppet(pl, dt); continue; }
        if (!pl.ai) { pl.update(dt, inp); continue; }
        if (fight && pl.ai.fighting) { pl.ai.active = true; pl.update(dt, pl.ai.fightInput(dt, this.boss)); continue; }
        const on = !busy && !p.dead;
        if (on && !pl.ai.active) pl.ai.place(p, true);
        pl.ai.active = on;
        if (on) pl.update(dt, pl.ai.input(dt, p));
      }
      if (!guest) this.chatter.update(dt);
      this.eaglets.update(dt);
      if (this.popi) { if (guest) this.popi.anim += dt; else this.popi.update(dt); }
      // Popi espera en el patio: al acercarte te ladra y te lo podés llevar
      // si ya bajaron sin pasar por las escenas (por ejemplo, con "Pelear con Aguilus" de la pausa),
      // ya tienen el equipo y Popi los espera en el patio
      if (this.counters.best > 20) { this.kitGiven = true; this.popiMet = true; }
      // ya equipados, la primera vez que pasan por el cantero Popi sale del arbusto grande
      // (aunque pasen saltando o volando por encima, sin pisarlo)
      const feet = p.y + p.h - SURFACE * TILE;
      const onCantero = feet > -7 * TILE && feet < 2 * TILE && p.cx > DIG_ZONE.c0 * TILE && p.cx < (DIG_ZONE.c1 + 1) * TILE;
      if (this.kitGiven && !this.popiMet && !guest && !p.dead && onCantero) this.startPopiScene(p);
      // partidas que ya habían abierto el primer regalo antes de que existieran las aguilitas:
      // aparecen la primera vez que vuelven a bajar de los 300 m
      else if (!this.aguiMet && this.openedGifts.includes(1) && !guest && !p.dead && p.onGround && p.depth > EAGLETS.from + (this.eagletsDue ? -4 : 2) && !(this.boss && this.boss.fighting) && this.sceneReady()) this.startEagletScene(p);
      // la primera vez que ven la lava de cerca (parados en el piso): escena
      else if (!this.lavaMet && !guest && !p.dead && p.onGround && p.depth > LAVA.from - 30 && !(this.boss && (this.boss.fighting || this.boss.state === 'scene'))) {
        this.lavaLookT = (this.lavaLookT || 0) - dt;
        if (this.lavaLookT <= 0) {
          this.lavaLookT = 0.4;
          const spot = this.world.lavaNear(p.cx, p.cy, 80);
          if (spot && p.y < CORE_ROW * TILE && this.sceneReady()) this.startLavaScene(p, spot);
        }
      }
      const nearDog = this.popiMet && !this.popi && Math.abs(p.cx - (DOG_POS.x + 10)) < 22 && Math.abs(p.y + p.h - (DOG_POS.y + 14)) < 12;
      if (nearDog && !this.wasNearDog) {
        this.audio.play('bark');
        this.addText(DOG_POS.x + 10, DOG_POS.y - 2, '¡GUAU!', '#fff4e0');
      }
      this.wasNearDog = nearDog;
      if (this.boss) { if (guest) this.boss.updateRemote(dt); else this.boss.update(dt); }
      const enteredShop = p.inShop && !nearDog && !this.wasInShop;
      this.wasInShop = p.inShop && !nearDog;
      if (fight) {
        // pelea con Aguilus: al lado de alguien caído, E (varias veces) lo levanta
        const fallen = !p.downed && this.boss.downedNear(p);
        const mateName = CHARACTERS[p.char === 'pablo' ? 'pancha' : 'pablo'].name;
        this.ui.setActButton(fallen ? 'REVIVIR' : null);
        this.ui.setPrompt(p.downed ? `¡Caíste! Esperá que ${mateName} te levante`
          : fallen ? this.ui.hint('Apretá E', 'Apretá X', 'Tocá REVIVIR') + ' varias veces' + (this.ui.ctl() === 'touch' ? '' : ' para levantarl' + (fallen.char === 'pablo' ? 'o' : 'a')) : null);
        if (inp.interact && fallen) this.boss.reviveTap(p, fallen);
      } else if (nearDog) {
        this.ui.setPrompt(this.ui.hint('Presioná E para llevar a Popi', 'Apretá X para llevar a Popi', null));
        this.ui.setActButton('POPI');
        if (inp.interact) this.togglePopi();
        this.tip('popi', '¡Es Popi! Te puede acompañar y ayudar a cavar');
      } else if (p.inShop && !this.kitGiven) {
        // la primera vez: Carlos les da el equipo
        if (enteredShop) this.addText(TRAILER_X + 31, SURFACE * TILE - TRAILER_H + 20, '¡HOLA!', '#fff4e0');
        this.ui.setPrompt(this.ui.hint('Presioná E para hablar con Carlos', 'Apretá X para hablar con Carlos', null));
        this.ui.setActButton('CARLOS');
        if (inp.interact) {
          if (guest) this.toast('Carlos habla con quien creó la sala: esperá que pase por la ventanita', null, 'warn');
          else this.startCarlosScene(p);
        }
      } else if (p.inShop && this.aguiMet && !this.gunGiven) {
        // volvieron escapando de las aguilitas: Carlos les da la pistola de agua
        if (enteredShop) this.addText(TRAILER_X + 31, SURFACE * TILE - TRAILER_H + 20, '¿QUÉ PASÓ?', '#fff4e0');
        this.ui.setPrompt(this.ui.hint('Presioná E para hablar con Carlos', 'Apretá X para hablar con Carlos', null));
        this.ui.setActButton('CARLOS');
        if (inp.interact) {
          if (guest) this.toast('Carlos habla con quien creó la sala: esperá que pase por la ventanita', null, 'warn');
          else this.startGunScene(p);
        }
      } else if (p.inShop && !this.popiMet) {
        // ya tienen el equipo, pero el taller abre recién después de lo de Popi
        if (enteredShop) this.addText(TRAILER_X + 31, SURFACE * TILE - TRAILER_H + 20, '¡A CAVAR!', '#fff4e0');
        this.ui.setPrompt('Carlos: ¡primero vayan a probar la pala en el cantero!');
        this.ui.setActButton(null);
      } else if (p.inShop) {
        // Carlos saluda desde la ventanita
        if (enteredShop) this.addText(TRAILER_X + 31, SURFACE * TILE - TRAILER_H + 20, '¡HOLA!', '#fff4e0');
        this.ui.setPrompt(this.ui.hint('Presioná E para comprar en la ventanita', 'Apretá X para comprar en la ventanita', null));
        this.ui.setActButton('TALLER');
        if (inp.interact) this.openShop();
        this.tip('shop', 'Este es el Taller rodante: por la ventanita se compran las mejoras');
      } else {
        if (JET_MODE === 'hover') {
          // jetpack nuevo: en el aire, E / X / APAGAR lo apaga
          const jetOn = p.hovering && !p.onGround;
          this.ui.setActButton(jetOn ? 'APAGAR' : null);
          if (inp.interact && jetOn) p.jetOff();
        } else {
          // modo vuelo del jetpack clásico (últimos niveles): E lo prende y lo apaga
          this.ui.setActButton(this.stats.hover ? (p.hovering ? 'ATERRIZAR' : 'VOLAR') : null);
          if (inp.interact && this.stats.hover) p.toggleHover();
        }
        if (p.resting && (p.energy < this.stats.energyMax - 0.5 || p.hp < HP_MAX - 0.5)) this.ui.setPrompt('Descansando... ♥');
        else this.ui.setPrompt(null);
      }
      this.counters.best = Math.max(this.counters.best, p.depth);
      this.audio.setDepth(p.depth);
      if (!guest) this.pickups.update(dt);
      this.updateTips(p);
      this.saveTimer += dt;
      if (this.saveTimer > 12) { this.saveTimer = 0; this.save(); }
    } else if (this.state === 'title' || this.state === 'splash') {
      this.audio.setDepth(0);
      if (inp.pause) this.ui.closeSub();
    } else if (this.state === 'intro') {
      this.audio.setDepth(0);
      this.scene.update(dt);
    } else if (this.state === 'scene') {
      if (this.scene) {
        // online: las partículas que larga la escena (humo, chispitas) también se ven en la pantalla del invitado
        this.particles.tap = this.net.isHost ? this.net.sceneFx : null;
        try { this.scene.update(dt); } finally { this.particles.tap = null; }
      }
    } else if (this.state === 'descend') {
      const d = this.descend;
      d.t += dt;
      if (d.t >= d.dur) { this.descend = null; this.state = 'title-done'; this.startPlaying(); }
    } else if (this.state === 'shop') {
      this.input.releaseLatch();
      if (inp.pause || inp.interact) this.closeShop();
    } else if (this.state === 'paused') {
      if (inp.pause && !this.ui.closeSub() && !document.getElementById('screen-pause').classList.contains('hidden')) this.resume();
    } else if (this.state === 'cinematic') {
      this.updateCinematic(dt);
    }

    if (this.state !== 'play') this.input.releaseLatch();

    // destellos de cofres cercanos
    for (const ch of this.world.chests) {
      if (ch.opened) continue;
      if (Math.random() < 0.08) {
        this.particles.add({ x: ch.c * TILE + 4 + (Math.random() - 0.5) * 18, y: ch.r * TILE - 6 + (Math.random() - 0.5) * 10, vx: 0, vy: -8, life: 0.7, max: 0.7, color: Math.random() < 0.5 ? '#ffd34d' : '#ff9ccc', star: true, grav: 0 });
      }
    }

    // fuentes de luz extra para la iluminación
    this.lights = [];
    const cx0 = this.cam.x / TILE - 12, cx1 = (this.cam.x + this.vw) / TILE + 12;
    const cy0 = this.cam.y / TILE - 12, cy1 = (this.cam.y + this.vh) / TILE + 12;
    if (this.popi) this.lights.push([this.popi.cx / TILE, this.popi.cy / TILE, 3.5, 0.85]);
    if (this.scene && this.scene.shine) this.lights.push([this.scene.shine.x / TILE, this.scene.shine.y / TILE, 9, 1]);
    if (this.boss && this.boss.fighting) this.lights.push([this.boss.x / TILE, (this.boss.y - 20) / TILE, 6, 0.9]);
    // online: en las escenas que manda el anfitrión, los actores llevan su luz (tu personaje quedó en otro lado)
    if ((this.state === 'remoteScene' || (this.state === 'scene' && this.net.linked)) && this.scene) for (const ac of Object.values(this.scene.actors)) this.lights.push([ac.x / TILE, (ac.y - 10) / TILE, 6, 0.95]);
    // las antorchas iluminan según el casco (también las que ya estaban puestas)
    const tr = this.stats.torchR || TORCH.radius, tm = Math.max(0, tr - 12);
    for (const tq of this.torches) {
      const tx = tq.x / TILE, ty = tq.y / TILE;
      if (tx < cx0 - tm || tx > cx1 + tm || ty < cy0 - tm || ty > cy1 + tm) continue;
      this.lights.push([tx, ty, tr, 0.95 + Math.sin(this.time * 9 + tq.seed) * 0.04]);
    }
    // chispas de magma subiendo en el núcleo
    if (this.cam.y + this.vh > CORE_ROW * TILE && Math.random() < dt * 14) {
      this.particles.add({ x: this.cam.x + Math.random() * this.vw, y: Math.min((BOTTOM_ROW - 3) * TILE, this.cam.y + this.vh + 4), vx: (Math.random() - 0.5) * 12, vy: -18 - Math.random() * 30, life: 3 + Math.random() * 3, max: 6, color: Math.random() < 0.6 ? '#ffb347' : '#ff6a1a', size: 1, grav: -2 });
    }
    // polvillo flotando en la luz de la linterna bajo tierra
    if (this.state === 'play' && p && p.depth > 8 && Math.random() < dt * 6) {
      const a = Math.random() * Math.PI * 2, d = 10 + Math.random() * 60;
      this.particles.add({ x: p.cx + Math.cos(a) * d, y: p.cy + Math.sin(a) * d * 0.7, vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.5) * 4, life: 2.5 + Math.random() * 2, max: 4, color: 'rgba(255,238,205,0.55)', size: 1, grav: 1 });
    }
    this.net.update(dt);
    this.particles.update(dt, this.world);
    this.texts.update(dt);
    this.updateCamera(dt);
    if (this.shakeT > 0) { this.shakeT -= dt; if (this.shakeT <= 0) this.shakeA = 0; }
    this.input.endFrame();
  }

  /** joystick fuera del juego: A pasa los diálogos, Start salta la escena; en los menús la cruz mueve y A aprieta */
  padUI(inp) {
    const st = this.state;
    if (['intro', 'scene', 'remoteScene'].includes(st) && this.scene) {
      if (this.scene.kitOpen) { if (inp.padA || inp.padB || inp.interact) this.ui.closeKit(); }
      else if (this.scene.noteOpen) { if (inp.padA || inp.padB) document.getElementById('intro-note-ok').click(); }
      else if (inp.padA) this.scene.advance();
      if (inp.padStart) this.scene.skip();
      return;
    }
    if (st === 'play' || st === 'descend') return;
    // lo que se apretó en un menú no pasa al juego si el menú se cierra en este mismo instante
    // (la B que cierra la pausa no cambia de herramienta; la A de "Seguir" no salta)
    if (inp.padB) inp.toolPressed = false;
    if (inp.padA) { inp.jumpPressed = false; inp.jetPressed = false; }
    const screens = [...document.querySelectorAll('.screen:not(.hidden)')];
    const top = screens[screens.length - 1];
    if (!top) return;
    if (inp.padB) {
      // B = atrás: toca el botón de volver o cerrar de la pantalla que está arriba (si no tiene, como Escape)
      const back = this.backButton(top);
      if (back) back.click();
      else {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape' }));
      }
      return;
    }
    const items = [...top.querySelectorAll('button, input[type=range], select')]
      .filter((el) => el.offsetParent !== null && !el.disabled && !el.closest('.hidden'));
    if (!items.length) return;
    let i = items.indexOf(document.activeElement);
    if (inp.padNav) { i = i < 0 ? 0 : (i + inp.padNav + items.length) % items.length; this.padFocus(items[i]); return; }
    if (i < 0) { if (inp.padA || inp.padSide) this.padFocus(items[0]); return; }
    const el = items[i];
    if (inp.padSide) {
      if (el.type === 'range') {
        const step = +el.step || (+el.max - +el.min) / 10 || 1;
        el.value = clamp(+el.value + inp.padSide * step, +el.min, +el.max);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      } else this.padFocus(items[(i + inp.padSide + items.length) % items.length]);
    }
    if (inp.padA && el.type !== 'range') el.click();
  }

  /** el botón de volver / cerrar de cada pantalla (para la B del joystick) */
  backButton(screen) {
    const ids = {
      'screen-settings': 'settings-ok', 'screen-controls': 'controls-ok', 'screen-songs': 'songs-ok',
      'screen-sfx': 'sfx-ok', 'screen-scenes': 'scenes-ok', 'screen-online': 'on-close', 'screen-shop': 'shop-close',
      'screen-gift': 'gift-ok', 'screen-pause': 'btn-resume',
    };
    if (ids[screen.id]) return document.getElementById(ids[screen.id]);
    if (screen.id === 'screen-msg') {
      // los avisos: "Cancelar" (o el botón secundario) si hay; si tiene un solo botón, ese
      const btns = [...screen.querySelectorAll('#msg-btns button')];
      return btns.find((b) => b.classList.contains('alt')) || (btns.length === 1 ? btns[0] : null);
    }
    return null;
  }

  padFocus(el) {
    for (const o of document.querySelectorAll('.pad-focus')) o.classList.remove('pad-focus');
    el.classList.add('pad-focus');
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest' });
  }

  /** lo compartido (lava, minerales, Popi, Aguilus, charlas) sin mover al personaje de esta pantalla */
  updateShared(dt) {
    this.counters.playTime += dt;
    this.world.updateLava(dt, this.cam.x, this.cam.y, this.vw, this.vh);
    this.world.steam.length = 0;
    for (const pl of this.players) if (pl.remote) this.net.stepPuppet(pl, dt);
    this.chatter.update(dt);
    if (this.popi) this.popi.update(dt);
    if (this.boss) this.boss.update(dt);
    this.pickups.update(dt);
  }

  updateTips(p) {
    if (!this.kitGiven) {
      if (p.x > 22 * TILE && p.depth < 2) this.tip('kit', 'Para poder cavar hace falta equipo: pasemos por el Taller de Carlos, la casa rodante del fondo a la derecha');
      return;
    }
    if (p.x > 27 * TILE && p.depth < 2) {
      this.tip('dig', 'Cavá en el cantero del medio del patio: ' + this.ui.hint('click hacia donde quieras (o J + dirección)', 'stick derecho hacia donde quieras (o stick izquierdo abajo)', 'joystick abajo o CAVAR'));
    }
    const jump = this.ui.hint('Espacio', 'A', 'SALTAR');
    if (p.depth > 14) this.tip('jet', JET_MODE === 'hover'
      ? `Jetpack: en el aire, tocá ${jump} otra vez y quedás flotando; con ${this.ui.hint('W', 'el stick', 'el joystick')} subís. ${jump} de nuevo lo apaga`
      : `Para subir: mantené ${jump} y volás con el jetpack`);
    if (JET_MODE === 'hover' && p.hovering && p.depth > 4) this.tip('jetoff', `Con el jetpack prendido te movés para todos lados. Para apagarlo en el aire: ${jump} otra vez (o ${this.ui.hint('E', 'X', 'APAGAR')})`);
    if (p.energy < this.stats.energyMax * 0.3 && p.depth > 4) this.tip('energy', 'Energía baja: volvé al departamento a descansar');
    if (this.money >= 60 && this.upgrades.pala === 0) this.tip('afford', '¡Ya te alcanza para mejorar la pala en el Taller!');
    if (p.depth > 30) this.tip('torch', this.ui.hint('Tip: en el Taller venden antorchas (se ponen con T)', 'Tip: en el Taller venden antorchas (se ponen con Y)', 'Tip: en el Taller venden antorchas para iluminar'));
    if (p.depth > 990) this.tip('lava', 'Cuidado con la lava: quema, y si cavás por debajo se derrama');
    if (this.stats.hover && p.depth > 4) this.tip('hover', `Tu jetpack tiene modo vuelo: ${this.ui.hint('apretá E', 'apretá X', 'tocá VOLAR')} para prenderlo o apagarlo`);
    if (p.depth > 40) this.tip('fall', JET_MODE === 'hover'
      ? `Ojo con las caídas: si venís cayendo, tocá ${jump} y el jetpack te hace frenar`
      : this.ui.hint('Ojo con las caídas: mantené S para bajar despacio con el jetpack', 'Ojo con las caídas: mantené LT para bajar despacio con el jetpack', 'Ojo con las caídas: para bajar despacio mantené SALTAR + joystick abajo'));
  }

  /** destellos de los minerales de las capas profundas (se ven aunque esté oscuro) */
  drawGlints(ctx, camX, camY, vw, vh, t) {
    const W = this.world;
    const c0 = Math.max(0, Math.floor(camX / TILE)), c1 = Math.min(W.w - 1, Math.ceil((camX + vw) / TILE));
    const r0 = Math.max(SURFACE, Math.floor(camY / TILE)), r1 = Math.min(W.h - 1, Math.ceil((camY + vh) / TILE));
    if (r0 > r1) return;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * W.w + c;
        const tt = W.tiles[i];
        const li = W.loot[i];
        const gem = li && ITEMS[li].glow;
        const g = GLINT[tt];
        if (!g && !gem) continue;
        const h = hash2(c, r, 99);
        if (!gem && h > g.p) continue;
        // destello corto cada tanto, con fase propia por bloque
        const s = Math.max(0, Math.sin(t * (gem ? 2.2 : 1.3) + h * 40)) ** (gem ? 6 : 14);
        if (s < 0.08) continue;
        const px = c * TILE + 1 + Math.floor(hash2(c, r, 7) * 6), py = r * TILE + 1 + Math.floor(hash2(c, r, 8) * 6);
        if (!W.solidPx(px, py)) continue;
        const col = gem ? `rgb(${ITEMS[li].glow.join(',')})` : g.col;
        const x = px - camX, y = py - camY;
        ctx.globalAlpha = Math.min(1, s * 1.2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y, 1, 1);
        ctx.fillStyle = col;
        if (s > 0.45) { ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x + 1, y, 1, 1); ctx.fillRect(x, y - 1, 1, 1); ctx.fillRect(x, y + 1, 1, 1); }
        if (s > 0.85) { ctx.globalAlpha = 0.5; ctx.fillRect(x - 2, y, 1, 1); ctx.fillRect(x + 2, y, 1, 1); ctx.fillRect(x, y - 2, 1, 1); ctx.fillRect(x, y + 2, 1, 1); }
      }
    }
    ctx.globalAlpha = 1;
  }

  updateCamera(dt) {
    const vw = this.vw, vh = this.vh;
    let tx, ty;
    const sky = ['splash', 'title', 'intro', 'descend'].includes(this.state) || !!(this.scene && this.scene.camRise);
    if ((this.state === 'intro' || this.state === 'scene') && this.scene) {
      this.scene.updateCam(dt);
      tx = this.cam.x; ty = this.cam.y;
    } else if (this.state === 'remoteScene' && this.net.sceneCam) {
      // online: la escena la maneja el anfitrión; la cámara sigue a la suya
      const c = this.net.sceneCam;
      // en un corte (la cámara del anfitrión saltó a otro lado) salta también acá; si no, la sigue suave
      const far = Math.hypot(c.x - (this.cam.x + vw / this.zoom / 2), c.y - (this.cam.y + vh / this.zoom / 2)) > 240;
      this.zoom += (c.z - this.zoom) * (far ? 1 : Math.min(1, dt * 10));
      tx = c.x - vw / this.zoom / 2; ty = c.y - vh / this.zoom / 2;
      if (far) { this.cam.x = tx; this.cam.y = ty; }
    } else if (this.state === 'descend') {
      const d = this.descend, u = clamp(d.t / d.dur, 0, 1);
      const e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
      tx = this.cam.x = d.x0 + (d.x1 - d.x0) * e;
      ty = this.cam.y = d.y0 + (d.y1 - d.y0) * e;
    } else if (this.state === 'title' || this.state === 'splash') {
      const tc = this.titleCam();
      tx = tc.x + Math.sin(this.time * 0.12) * 60;
      // antes de la intro la cámara está bien arriba: de ahí baja hasta el patio
      ty = this.state === 'splash' ? tc.y - SPLASH_UP : tc.y;
    } else if (this.boss && this.boss.fighting) {
      // pelea: encuadre fijo con el piso abajo, para ver a Aguilus volando arriba
      const p = this.players[0];
      tx = p.cx * 0.6 + this.boss.x * 0.4 - vw / 2;
      ty = this.boss.floorY - vh * 0.84;
    } else {
      const p = this.players[0];
      tx = p.cx - vw / 2;
      ty = p.cy - vh / 2;
    }
    const k = Math.min(1, dt * (sky && this.state !== 'remoteScene' ? 1.5 : 9));
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    const z = this.zoom || 1;
    const maxX = WORLD_W * TILE - vw / z;
    this.cam.x = maxX < 0 ? maxX / 2 : clamp(this.cam.x, 0, maxX);
    // en el título la cámara puede subir más allá del borde del mundo: arriba solo hay cielo
    this.cam.y = clamp(this.cam.y, sky ? -2000 : 0, WORLD_H * TILE - vh / z);
  }

  /**
   * parallax vertical cuando la cámara baja del cielo en la intro:
   * cuántos px está la cámara por arriba del encuadre del patio
   */
  skyLift(camY, vh) {
    // va prendido desde la pantalla del botón y durante toda la bajada, siempre con la misma fuerza:
    // así cada capa se mueve siempre para el mismo lado y las lejanas más lento que las cercanas
    const on = this.state === 'splash' || (this.state === 'intro' && this.scene && this.scene.camDrop);
    if (!on) return 0;
    return Math.max(0, SURFACE * TILE - vh * 0.6 - camY);
  }

  render() {
    // zoom de cámara (solo lo usa la intro): achica la vista y agranda los pixeles
    const z = this.zoom || 1;
    const ctx = this.ctx, vw = this.vw / z, vh = this.vh / z;
    let sx = 0, sy = 0;
    if (this.shakeT > 0) { sx = (Math.random() - 0.5) * this.shakeA * 2; sy = (Math.random() - 0.5) * this.shakeA * 2; }
    const S = this.scale * z;
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const camX = Math.round((this.cam.x + sx) * S) / S, camY = Math.round((this.cam.y + sy) * S) / S;
    const t = this.time;

    const lift = this.skyLift(camY, vh);
    this.bg.draw(ctx, camX, camY, vw, vh, t, lift, 1 / S);
    this.coreBg.draw(ctx, camX, camY, vw, vh, t, this.vw, this.vh);
    this.structs.drawBackdrop(ctx, camX, camY, t, lift, 1 / S);
    this.structs.drawBuildings(ctx, camX, camY, t);
    this.world.draw(ctx, camX, camY, vw, vh);
    this.world.drawLava(ctx, camX, camY, vw, vh, t);

    // círculo de cavado: puntitos que se van cerrando a medida que avanza el palazo
    for (const p of this.players) {
      if (!p.digging || !p.digPoint) continue;
      const { cx, cy, R } = p.digPoint;
      const n = 22;
      const shown = p.tooHard ? n : Math.ceil(n * Math.min(1, p.digProg + 0.08));
      ctx.fillStyle = p.tooHard ? 'rgba(255,90,110,0.75)' : 'rgba(255,244,224,0.55)';
      for (let i = 0; i < shown; i++) {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
        ctx.fillRect(Math.round(cx + Math.cos(a) * R - camX), Math.round(cy + Math.sin(a) * R - camY), 1, 1);
      }
    }
    // mira del mouse (en la pelea o con la pistola en la mano, una mira de agua más grande)
    const gunAim = (this.boss && this.boss.fighting) || (this.players[0] && this.players[0].tool === 'gun');
    if (this.state === 'play' && gunAim && !this.ui.isTouch && this.input.mouseSeen && this.input.lastDevice !== 'pad') {
      const mx = Math.round(this.input.mouse.x), my = Math.round(this.input.mouse.y);
      ctx.fillStyle = 'rgba(29,20,32,0.75)';
      for (const [a, b, w, h] of [[-5, -1, 3, 3], [3, -1, 3, 3], [-1, -5, 3, 3], [-1, 3, 3, 3]]) ctx.fillRect(mx + a, my + b, w, h);
      ctx.fillStyle = this.input.mouse.down ? '#ffffff' : '#7fd8ff';
      ctx.fillRect(mx - 4, my, 2, 1); ctx.fillRect(mx + 3, my, 2, 1); ctx.fillRect(mx, my - 4, 1, 2); ctx.fillRect(mx, my + 3, 1, 2);
      ctx.fillRect(mx, my, 1, 1);
    } else if (this.state === 'play' && !this.ui.isTouch && this.input.mouseSeen && this.input.lastDevice !== 'pad') {
      const mx = Math.round(this.input.mouse.x), my = Math.round(this.input.mouse.y);
      ctx.fillStyle = 'rgba(29,20,32,0.7)';
      ctx.fillRect(mx - 3, my, 2, 1); ctx.fillRect(mx + 2, my, 2, 1); ctx.fillRect(mx, my - 3, 1, 2); ctx.fillRect(mx, my + 2, 1, 2);
      ctx.fillStyle = this.input.mouse.latched ? '#ff7eb6' : '#fff4e0';
      ctx.fillRect(mx - 3, my - 1, 2, 1); ctx.fillRect(mx + 2, my - 1, 2, 1); ctx.fillRect(mx - 1, my - 3, 1, 2); ctx.fillRect(mx - 1, my + 2, 1, 2);
    }

    // cofres
    for (const ch of this.world.chests) {
      const x = ch.c * TILE - 3 - camX, y = ch.r * TILE - 11 - camY;
      if (x < -30 || x > vw + 30 || y < -40 || y > vh + 30) continue;
      if (!ch.opened) {
        ctx.fillStyle = 'rgba(255,200,230,0.18)';
        const r = 10 + Math.sin(t * 3) * 2;
        ctx.beginPath(); ctx.arc(x + 7.5, y + 5, r, 0, Math.PI * 2); ctx.fill();
      }
      drawChest(ctx, x, y, ch.open);
      if (this.cine && this.cine.ch === ch) {
        const rise = Math.min(1, Math.max(0, (this.cine.t - 0.4) / 1.2));
        drawGiftBox(ctx, x + 2, Math.round(y - 4 - rise * 18 + Math.sin(t * 5) * rise));
      }
    }

    // perro salchicha del taller: mueve la cola más rápido si estás cerca
    const p0 = this.players[0];
    const near = this.state === 'play' && p0 && this.wasNearDog;
    const blink = (t % 4.3) > 4.15;
    const wag = Math.floor(t / (near ? 0.11 : 0.55)) % 2;
    const dogSpr = blink ? DOG.blink : near ? (wag ? DOG.happyB : DOG.happyA) : (wag ? DOG.b : DOG.a);
    // (mientras Popi es parte de una escena, o todavía está escondido en el Gol o en el arbusto, el de la escena es el único)
    const popiActing = !!(this.scene && this.scene.actors && this.scene.actors.popi) || (this.popiHiding && !!this.scene);
    if (!this.popi && this.popiMet && this.state !== 'intro' && !popiActing) ctx.drawImage(dogSpr, DOG_POS.x - camX, DOG_POS.y - camY);
    if (!this.popi && this.popiMet && near && Math.random() < 0.02) {
      this.particles.add({ x: DOG_POS.x + 5, y: DOG_POS.y - 2, vx: 0, vy: -12, life: 1, max: 1, heart: true, grav: 0 });
    }

    for (const tq of this.torches) {
      const x = tq.x - camX, y = tq.y - camY;
      if (x < -10 || x > vw + 10 || y < -14 || y > vh + 14) continue;
      drawTorch(ctx, x, y, t, tq.seed);
    }
    this.pickups.draw(ctx, camX, camY, t);
    const inGame = !['splash', 'title', 'intro', 'scene', 'remoteScene'].includes(this.state);
    if (this.boss && inGame) this.boss.draw(ctx, camX, camY);
    if (inGame) this.eaglets.draw(ctx, camX, camY);
    if (this.scene) this.scene.draw(ctx, camX, camY);
    if (this.popi && inGame) this.popi.draw(ctx, camX, camY);
    // el compañero se dibuja primero: el personaje que manejás siempre queda adelante
    if (inGame) for (const p of [...this.players].reverse()) if (!p.ai || (p.ai.active && !this.players[0].dead)) p.draw(ctx, camX, camY);
    this.particles.draw(ctx, camX, camY);
    this.lighting.draw(ctx, this, camX, camY, vw, vh, t);
    this.drawGlints(ctx, camX, camY, vw, vh, t);
    this.texts.draw(ctx, camX, camY);
    if (this.boss && inGame) this.boss.drawOverlay(ctx, camX, camY);
    if (inGame) this.eaglets.drawOverlay(ctx, camX, camY);
    if (inGame) this.chatter.draw(ctx, camX, camY, vw);

    if (inGame) this.ui.updateHUD();
  }
}

function start(data) {
  window.game = new Game(data || {});
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) {
    hot.snapshot(() => {
      const g = window.game;
      g.save();
      return { resume: ['play', 'shop', 'paused', 'gift', 'cinematic', 'faint'].includes(g.state) };
    });
  }
}
const hot = window.claude && window.claude.hot;
if (hot && hot.ready) hot.ready(start);
else start((hot && hot.data) || {});
export { PATIO };
