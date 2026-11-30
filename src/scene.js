// Escenas con diálogos (la intro, el encuentro con Aguilus y el final): actores, cámara con zoom,
// caja de diálogo y guión. El guión es una función generadora: cada `yield` espera a que termine lo anterior.
import { getCharFrames, CHAR_PAL, CHAR_W, CHAR_H, drawText, DOG, POPI, ICON_URL, charPortrait, drawDrill, drawWaterGun, drawArmShovel } from './sprites.js';
import { drawAguilus, aguilusPortrait, AG_H } from './aguilus.js';
import { eagletFrame } from './eagletart.js';
import { shoeCanvas } from './giftart.js';

let SHOE_PAIR = null;
/** las zapatillas chiquitas, para verlas en el piso */
function shoePairSprite() {
  if (!SHOE_PAIR) {
    const s = shoeCanvas(11, 6);
    const c = document.createElement('canvas'); c.width = s.width + 5; c.height = s.height + 2;
    const x = c.getContext('2d');
    x.drawImage(s, 5, 0); x.drawImage(s, 0, 2);
    SHOE_PAIR = c;
  }
  return SHOE_PAIR;
}
import { clamp, pixelLine } from './util.js';
import { TILE, SURFACE } from './config.js';
import { T } from './tiles.js';

let carlosFace = null;
export const SPEAKERS = {
  pablo: { name: 'Pablo', icon: () => ICON_URL.char_pablo },
  pancha: { name: 'Panchi', icon: () => ICON_URL.char_pancha },
  popi: { name: 'Popi', icon: () => DOG.happyA.toDataURL() },
  carlos: { name: 'Carlos', icon: () => carlosFace || (carlosFace = charPortrait('carlos', 1).toDataURL()) },
  aguilus: { name: 'Aguilus', icon: () => aguilusPortrait() },
  // la voz de alguien que no se ve (Aguilus, antes de aparecer): retrato en sombra
  voz: { name: '???', icon: () => aguilusPortrait(true) },
};

const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);

export class Scene {
  /**
   * script(sc): generador con el guión.
   * onEnd(skipped): se llama al terminar; onSkip(): acomoda todo si se salta la escena.
   */
  constructor(game, script, { onEnd = null, onSkip = null } = {}) {
    this.g = game;
    this.ui = game.ui;
    this.t = 0;
    this.actors = {};
    this.follow = null;
    this.fixed = null;
    this.tween = null;
    this.camDrop = null;
    this.camRise = null; // subida al cielo del final (lo inverso de la bajada de la intro)
    this.shine = null;   // brillo dorado sobre algo (el cofre en la intro)
    this.zoomT = 1;
    this.line = null;
    this.noteOpen = false;
    this.feathers = [];
    this.done = false;
    this._fb = false;
    this.onEnd = onEnd;
    this.onSkip = onSkip;
    this.onKey = (e) => {
      if (['Space', 'Enter', 'KeyE', 'NumpadEnter'].includes(e.code)) {
        if (this.kitOpen) { e.preventDefault(); if (!e.repeat) this.ui.closeKit(); } else this.advance();
      }
      if (e.code === 'Escape') this.skip();
    };
    window.addEventListener('keydown', this.onKey);
    this.co = script(this);
    this.waitFn = null;
    this.step();
  }

  /** modo "recuerdo": la imagen se pone sepia con bordes de sueño */
  get flashback() { return this._fb; }
  set flashback(v) { this._fb = !!v; this.ui.setFlashback(!!v); }

  // ------------------------------------------------------------
  //  Pasos del guión
  // ------------------------------------------------------------
  /** agrega un actor con los pies en (x, y) */
  actor(id, x, y, opts = {}) {
    const a = { id, x, y, facing: -1, target: null, ty: null, fallTo: null, vy: 0, speed: 30, vspeed: 60, pose: 'idle', flying: false, walkT: 0, emote: null, emoteT: 0, phase: Math.random() * 3, hidden: false, lockFacing: false, ...opts };
    this.actors[id] = a;
    return a;
  }

  /** zoom de la cámara; en reposo queda en una escala entera para que los pixeles salgan parejos */
  setZoom(z, snap = false) {
    const S = this.g.scale || 1;
    this.zoomT = Math.max(1, Math.round(S * z)) / S;
    if (snap) this.g.zoom = this.zoomT;
  }

  viewW() { return this.g.vw / this.g.zoom; }
  viewH() { return this.g.vh / this.g.zoom; }

  wait(s) { const end = this.t + s; return () => this.t >= end; }

  walk(id, x, speed) { const a = this.actors[id]; a.target = x; if (speed) a.speed = speed; }

  /** vuela (con el jetpack o con alas) hasta (x, y) */
  fly(id, x, y, speed = 90) {
    const a = this.actors[id];
    a.target = x; a.ty = y; a.speed = speed; a.vspeed = speed; a.flying = true;
  }

  /** cae con gravedad hasta el piso `y` */
  drop(id, y) { const a = this.actors[id]; a.fallTo = y; a.vy = 0; }

  arrive(...ids) {
    return () => ids.every((id) => { const a = this.actors[id]; return a.target === null && a.ty === null && a.fallTo === null; });
  }

  emote(id, ch) { const a = this.actors[id]; a.emote = ch; a.emoteT = 0; }

  caption(text) { this.ui.introCaption(text); }

  say(who, text) {
    this.line = { who, text, shown: 0, t: 0, hold: 2.8 + text.length * 0.045 };
    const sp = SPEAKERS[who];
    this.ui.introSay(sp.name, sp.icon(), '');
    return () => this.line === null;
  }

  /** el cartel con el equipo de Carlos: espera a que toquen el botón */
  kit() {
    this.kitOpen = true;
    this.ui.introSay(null);
    this.ui.introKit(true, () => { this.kitOpen = false; });
    return () => !this.kitOpen;
  }

  note(text) {
    this.noteOpen = true;
    this.ui.introSay(null);
    this.ui.introNote(text, () => { this.noteOpen = false; this.g.audio.play('paper'); });
    return () => !this.noteOpen;
  }

  /**
   * la cámara baja del cielo (desde donde esté) hasta su encuadre (`fixed` o `follow`) con el zoom `z`,
   * en `dur` segundos; el zoom se acerca recién en el último tramo
   */
  descend(dur, z = this.zoomT) {
    const g = this.g, c = g.cam;
    this.setZoom(z);
    const z0 = g.zoom;
    g.zoom = this.zoomT;
    const tg = this.camTarget();
    const cx1 = tg.x + this.viewW() / 2, cy1 = tg.y + this.viewH() / 2;
    g.zoom = z0;
    this.camDrop = { t: 0, dur, z0, z1: this.zoomT, cx0: c.x + this.viewW() / 2, cy0: c.y + this.viewH() / 2, cx1, cy1 };
    return () => this.camDrop === null;
  }

  /**
   * lo inverso de `descend`: la cámara primero se aleja (vuelve al zoom normal) y sube al cielo
   * hasta dejar la esquina de arriba a la izquierda en (x, y), en `dur` segundos
   */
  rise(x, y, dur) {
    const g = this.g, c = g.cam;
    this.follow = null; this.fixed = null; this.tween = null;
    this.setZoom(1);
    this.camRise = { t: 0, dur, z0: g.zoom, cx0: c.x + this.viewW() / 2, cy0: c.y + this.viewH() / 2, x1: x, y1: y };
    return () => this.camRise === null;
  }

  pan(x, y, dur) {
    const c = this.g.cam;
    this.follow = null; this.fixed = null;
    this.tween = { x0: c.x, y0: c.y, x1: x, y1: y, t: 0, dur };
    return () => this.tween === null;
  }

  step() {
    if (this.done) return;
    const r = this.co.next();
    if (r.done) { this.finish(); return; }
    this.waitFn = r.value;
  }

  /** click / espacio: completa la línea que se está escribiendo o pasa a la siguiente */
  advance() {
    if (this.done || this.noteOpen || this.kitOpen) return;
    const L = this.line;
    if (!L) return;
    if (L.shown < L.text.length) { L.shown = L.text.length; this.ui.introText(L.text); }
    else this.endLine();
  }

  endLine() {
    this.line = null;
    this.ui.introSay(null);
  }

  skip() {
    if (this.done) return;
    if (this.onSkip) this.onSkip(this);
    this.finish(true);
  }

  finish(skipped = false) {
    if (this.done) return;
    this.done = true;
    window.removeEventListener('keydown', this.onKey);
    this.ui.introSay(null);
    this.ui.introCaption(null);
    this.ui.introNote(null);
    this.ui.introKit(false);
    this.ui.fade(false);
    this.ui.setFlashback(false);
    this.g.zoom = 1;
    if (this.onEnd) this.onEnd(skipped, this);
  }

  // ------------------------------------------------------------
  //  Update
  // ------------------------------------------------------------
  update(dt) {
    if (this.done) return;
    this.t += dt;
    for (const a of Object.values(this.actors)) {
      if (a.alpha < 1) a.alpha = Math.min(1, a.alpha + dt * (a.fadeIn || 2.5)); // `fadeIn`: más lento (aparecer con un hechizo)
      // `ground`: sube y baja los escalones de a poco (va siguiendo la altura del piso)
      if (a.ground) a.y += (this.groundY(a.x) - a.y) * Math.min(1, dt * 16);
      if (a.target !== null) {
        const d = a.target - a.x, dir = Math.sign(d);
        if (!a.lockFacing && (!a.flying || Math.abs(d) > 1)) a.facing = dir || a.facing;
        a.x += dir * Math.min(Math.abs(d), a.speed * dt);
        a.walkT += dt;
        if (Math.abs(a.target - a.x) < 0.01) { a.x = a.target; a.target = null; }
      }
      if (a.ty !== null) {
        const d = a.ty - a.y;
        a.y += Math.sign(d) * Math.min(Math.abs(d), a.vspeed * dt);
        if (Math.abs(a.ty - a.y) < 0.01) { a.y = a.ty; a.ty = null; }
      }
      if (a.fallTo !== null) {
        a.vy = Math.min(a.vy + 640 * dt, 430);
        a.y += a.vy * dt;
        if (a.y >= a.fallTo) {
          a.y = a.fallTo; a.fallTo = null; a.vy = 0;
          this.g.audio.play('land');
          for (let i = 0; i < 5; i++) this.g.particles.add({ x: a.x + (Math.random() - 0.5) * 8, y: a.y, vx: (Math.random() - 0.5) * 40, vy: -Math.random() * 20, life: 0.4, max: 0.4, color: 'rgba(210,190,160,0.8)', size: 1, grav: 60 });
        }
      }
      if (a.flying && a.id !== 'aguilus' && !a.kind && (a.target !== null || a.ty !== null) && Math.random() < 0.5) {
        // humito del jetpack
        this.g.particles.add({ x: a.x - a.facing * 5, y: a.y - 4, vx: (Math.random() - 0.5) * 10, vy: 30 + Math.random() * 20, life: 0.4, max: 0.4, color: 'rgba(230,220,210,0.6)', size: 2, grav: -10, smoke: true });
      }
      if (a.emote) { a.emoteT += dt; if (a.emoteT > 2.2) a.emote = null; }
    }
    for (const f of this.feathers) {
      f.t += dt;
      if (f.landed) continue;
      f.y += f.vy * dt;
      if (f.y >= f.floor - 2) { f.y = f.floor - 2; f.landed = true; }
    }
    const L = this.line;
    if (L) {
      L.t += dt;
      const before = Math.floor(L.shown);
      if (L.shown < L.text.length) {
        L.shown = Math.min(L.text.length, L.shown + dt * 40);
        const now = Math.floor(L.shown);
        if (now !== before) {
          this.ui.introText(L.text.slice(0, now));
          if (L.who === 'popi') { if (before === 0) this.g.audio.play('bark'); } else if (now % 3 === 0 && /\S/.test(L.text[now - 1] || '')) this.g.audio.play('talk');
        }
      } else if (L.t > L.text.length / 40 + L.hold) this.endLine();
    }
    if (this.tween) {
      const tw = this.tween;
      tw.t += dt;
      if (tw.t >= tw.dur) this.tween = null;
    }
    if (this.shine) this.shine.t += dt;
    if (this.camRise) {
      const d = this.camRise;
      d.t += dt;
      if (d.t >= d.dur) { this.g.zoom = 1; this.g.cam.x = d.x1; this.g.cam.y = d.y1; this.camRise = null; }
    }
    if (this.camDrop) {
      this.camDrop.t += dt;
      if (this.camDrop.t >= this.camDrop.dur) { this.g.zoom = this.camDrop.z1; this.camDrop = null; this.snapCam(); }
    }
    if (this.waitFn && this.waitFn()) { this.waitFn = null; this.step(); }
  }

  /** altura del piso bajo `x` cerca de la superficie (escalera, descanso, departamento o patio) */
  groundY(x) {
    const W = this.g.world, S = SURFACE;
    const c = clamp(Math.floor(x / TILE), 3, 76);
    for (let r = S - 8; r <= S + 1; r++) if (W.get(c, r) !== T.AIR) return r * TILE;
    return S * TILE;
  }

  snapCam() {
    this.g.zoom = this.zoomT;
    const c = this.camTarget();
    this.g.cam.x = c.x; this.g.cam.y = c.y;
  }

  camTarget() {
    const g = this.g;
    if (this.follow) {
      const as = this.follow.map((id) => this.actors[id]);
      const mx = as.reduce((s, a) => s + a.x, 0) / as.length;
      const my = as.reduce((s, a) => s + a.y, 0) / as.length;
      return { x: mx - this.viewW() / 2, y: my - this.viewH() * 0.6 };
    }
    // el punto fijo queda un poco arriba del centro: abajo va la caja de diálogo
    if (this.fixed) return { x: this.fixed.x - this.viewW() / 2, y: this.fixed.y - this.viewH() * (this.fixed.k ?? 0.38) };
    return { x: g.cam.x, y: g.cam.y };
  }

  /** mueve la cámara del juego (la llama Game.updateCamera durante las escenas) */
  updateCam(dt) {
    const c = this.g.cam, g = this.g;
    if (this.camDrop) {
      // bajada del cielo: movimiento suave de punta a punta y el zoom que se acerca al final
      const d = this.camDrop, u = clamp(d.t / d.dur, 0, 1), e = ease(u);
      const uz = clamp((u - 0.45) / 0.55, 0, 1);
      g.zoom = d.z0 + (d.z1 - d.z0) * uz * uz * (3 - 2 * uz);
      c.x = d.cx0 + (d.cx1 - d.cx0) * e - g.vw / g.zoom / 2;
      c.y = d.cy0 + (d.cy1 - d.cy0) * e - g.vh / g.zoom / 2;
      return;
    }
    if (this.camRise) {
      // subida al cielo: primero se aleja el zoom (en la primera mitad) y el movimiento es suave de punta a punta
      const d = this.camRise, u = clamp(d.t / d.dur, 0, 1), e = ease(u);
      const uz = clamp(u / 0.55, 0, 1);
      g.zoom = d.z0 + (1 - d.z0) * uz * uz * (3 - 2 * uz);
      const cx1 = d.x1 + g.vw / 2, cy1 = d.y1 + g.vh / 2;
      c.x = d.cx0 + (cx1 - d.cx0) * e - g.vw / g.zoom / 2;
      c.y = d.cy0 + (cy1 - d.cy0) * e - g.vh / g.zoom / 2;
      return;
    }
    // el zoom va despacio hacia su objetivo y se queda clavado al llegar
    const dz = this.zoomT - g.zoom;
    g.zoom = Math.abs(dz) < 0.004 ? this.zoomT : g.zoom + dz * Math.min(1, dt * 2.4);
    if (this.tween) {
      const tw = this.tween, u = ease(clamp(tw.t / tw.dur, 0, 1));
      c.x = tw.x0 + (tw.x1 - tw.x0) * u;
      c.y = tw.y0 + (tw.y1 - tw.y0) * u;
      return;
    }
    const tg = this.camTarget();
    // `lock`: la cámara queda clavada en el punto mientras cambia el zoom (acercamiento recto, sin curvas)
    if (this.fixed && this.fixed.lock) { c.x = tg.x; c.y = tg.y; return; }
    const k = Math.min(1, dt * (this.camSpeed || 2.6));
    c.x += (tg.x - c.x) * k;
    c.y += (tg.y - c.y) * k;
  }

  // ------------------------------------------------------------
  //  Dibujo
  // ------------------------------------------------------------
  draw(ctx, camX, camY) {
    if (this.done) return;
    if (this.shine) {
      // halo dorado que late (se suma a la luz, así brilla aunque esté oscuro)
      const sh = this.shine, k = Math.min(1, sh.t / 0.6) * (0.75 + Math.sin(sh.t * 5) * 0.25);
      const x = sh.x - camX, y = sh.y - camY, r = 22 + Math.sin(sh.t * 5) * 3;
      const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(255,226,120,${0.55 * k})`);
      gr.addColorStop(0.5, `rgba(255,190,90,${0.22 * k})`);
      gr.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = gr;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.restore();
    }
    // las posiciones se redondean en el mundo (de a pixel de pantalla), no después de restar la cámara:
    // así, cuando la cámara se mueve, los personajes quedan clavados al piso en vez de ir saltando
    const px = 1 / ((this.g.scale || 1) * (this.g.zoom || 1));
    const snap = (v) => Math.round(v / px) * px;
    for (const f of this.feathers) {
      const fx = Math.round(f.x + (f.landed ? 0 : Math.sin(f.t * 5) * 3)), fy = Math.round(f.y);
      drawFeather(ctx, fx - camX, fy - camY, f.landed);
    }
    for (const a of Object.values(this.actors)) {
      if (a.hidden) continue;
      ctx.globalAlpha = a.alpha ?? 1;
      let sx, sy, headY;
      if (a.kind === 'eaglet') {
        // aguilita: aleteando (y en el lugar, sube y baja un poquito)
        const fr = eagletFrame(a.facing, this.t + a.phase);
        const bob = a.target === null && a.ty === null ? Math.round(Math.sin((this.t + a.phase) * 4) * 2) : 0;
        ctx.drawImage(fr, Math.round(snap(a.x) - camX - 7), Math.round(snap(a.y) - camY - 5 + bob));
        continue;
      } else if (a.kind === 'shoes') {
        // el par de zapatillas en el piso (las que deja Aguilus)
        const s = shoePairSprite();
        ctx.drawImage(s, Math.round(snap(a.x) - camX - s.width / 2), Math.round(snap(a.y) - camY - s.height + 1));
        continue;
      } else if (a.id === 'popi') {
        // Popi con su casquito: camina, salta o mueve la cola
        const set = POPI[a.facing > 0 ? 'right' : 'left'];
        const moving = a.target !== null || a.ty !== null;
        const tt = this.t + a.phase;
        const f = a.fallTo !== null ? set.air : moving ? (Math.floor(a.walkT * 10) % 2 ? set.walkA : set.walkB) : tt % 3.7 > 3.55 ? set.blink : Math.floor(tt * 3) % 2 ? set.idleA : set.idleB;
        sx = snap(a.x - f.width / 2) - camX;
        sy = snap(a.y + 1 - f.height) - camY;
        ctx.drawImage(f, Math.round(sx), Math.round(sy));
        headY = sy - 2;
        sx -= CHAR_W / 2 - f.width / 2;
      } else if (a.id === 'aguilus') {
        const ox = snap(a.x) - camX, oy = snap(a.y) - camY, rx = Math.round(ox), ry = Math.round(oy);
        ctx.save(); ctx.translate(ox - rx, oy - ry);
        drawAguilus(ctx, rx, ry, a.facing, a.pose, this.t + a.phase, false, !!a.shoes);
        ctx.restore();
        sx = snap(a.x - CHAR_W / 2) - camX;
        sy = snap(a.y - AG_H) - camY + (a.pose === 'weak' ? 6 : 0);
        headY = sy;
      } else {
        if (!CHAR_PAL[a.id]) continue; // un actor que no es un personaje: mejor no dibujarlo que romper el juego
        // sin jetpack en la intro y hasta que Carlos les da el equipo
        const noJet = this.g.state === 'intro' || this.g.state === 'remoteScene' && !this.g.kitGiven || this.g.state === 'scene' && !this.g.kitGiven;
        const frames = getCharFrames(a.id, noJet ? -1 : 0)[a.facing > 0 ? 'right' : 'left'];
        let frame = 'idle', bob = 0;
        const moving = a.target !== null || a.ty !== null;
        if (a.flying || a.fallTo !== null) frame = 'air';
        else if (moving) {
          frame = ['walkA', 'walkB', 'walkC', 'walkB'][Math.floor(a.walkT * 9) % 4];
          bob = frame === 'walkB' ? 1 : 0;
        } else {
          const tt = this.t + a.phase;
          frame = tt % 3.4 > 3.25 ? 'blink' : tt % 1.6 > 1.0 ? 'idleB' : 'idle';
          bob = frame === 'idleB' ? 1 : 0;
        }
        sx = snap(a.x - CHAR_W / 2) - camX;
        sy = snap(a.y - CHAR_H) - camY;
        headY = sy;
        if (a.flying && moving) {
          const nx = a.facing > 0 ? sx + 1 : sx + CHAR_W - 3, len = 3 + Math.floor(Math.random() * 3);
          ctx.fillStyle = '#ff8a3d'; ctx.fillRect(nx, sy + 16, 2, len);
          ctx.fillStyle = '#ffd34d'; ctx.fillRect(nx, sy + 16, 2, len - 2);
        }
        if (a.pose === 'search') {
          // agachado revolviendo debajo de la cama
          sx += Math.round(Math.sin(this.t * 30));
          ctx.drawImage(frames.idle, 0, 0, CHAR_W, 16, sx, sy + 5, CHAR_W, 16);
          ctx.drawImage(frames.idle, 0, CHAR_H - 3, CHAR_W, 3, sx, sy + CHAR_H - 3, CHAR_W, 3);
          drawArm(ctx, sx, sy + 5, a.facing, 0, a.id, 0.4 + Math.sin(this.t * 18) * 0.5);
        } else {
          ctx.drawImage(frames[frame], sx, sy);
          if (a.tool && a.pose !== 'hug') drawTool(ctx, sx, sy, a, bob, this.g);
          else {
            const ang = a.pose === 'hug' ? 0.1 : a.flying ? -0.6 : moving ? 1.1 + Math.sin(a.walkT * 9 * Math.PI / 2) * 0.35 : 1.25;
            drawArm(ctx, sx, sy, a.facing, bob, a.id, ang);
          }
        }
      }
      const talking = this.line && this.line.who === a.id;
      if (a.emote) drawEmote(ctx, sx + CHAR_W / 2, headY - 3 - (a.emoteT < 0.15 ? 2 : 0), a.emote);
      else if (talking) {
        const by = headY - 4 + Math.round(Math.sin(this.t * 6));
        ctx.fillStyle = '#1d1420'; ctx.fillRect(sx + 6, by - 1, 5, 1); ctx.fillRect(sx + 7, by, 3, 1); ctx.fillRect(sx + 8, by + 1, 1, 1);
        ctx.fillStyle = '#fff4e0'; ctx.fillRect(sx + 7, by - 1, 3, 1); ctx.fillRect(sx + 8, by, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }
}

function drawArm(ctx, sx0, sy0, facing, bob, id, ang) {
  // el cuerpo puede caer entre pixeles del arte (va de a pixel de pantalla): el brazo se dibuja
  // en coordenadas enteras y se corre lo mismo que el cuerpo, así no se queda atrás
  const sx = Math.round(sx0), sy = Math.round(sy0);
  ctx.save();
  ctx.translate(sx0 - sx, sy0 - sy);
  drawArmAt(ctx, sx, sy, facing, bob, id, ang);
  ctx.restore();
}

/** taladro o súper pistola de agua en la mano de un actor (en coordenadas enteras, como el brazo) */
function drawTool(ctx, sx0, sy0, a, bob, g) {
  const sx = Math.round(sx0), sy = Math.round(sy0);
  ctx.save();
  ctx.translate(sx0 - sx, sy0 - sy);
  if (a.tool === 'water') drawWaterGun(ctx, sx, sy, a.facing, bob, a.gunAng ?? 0.3, a.id);
  else if (a.tool === 'shovel') drawArmShovel(ctx, sx, sy, a.facing, bob, 1.0, 1.05, Math.max(0, g.upgrades.pala || 0), a.id, 4);
  else drawDrill(ctx, sx, sy, a.facing, bob, 0.9, Math.max(3, g.upgrades.pala || 0), a.id, 0);
  ctx.restore();
}

function drawArmAt(ctx, sx, sy, facing, bob, id, ang) {
  const pal = CHAR_PAL[id];
  const mx = (lx) => (facing > 0 ? sx + Math.round(lx) : sx + CHAR_W - 1 - Math.round(lx));
  const hx = 10 + Math.cos(ang) * 3, hy = 11 + bob + Math.sin(ang) * 3;
  pixelLine(ctx, mx(10), sy + 11 + bob, mx(hx), sy + Math.round(hy), pal.C);
  ctx.fillStyle = pal.s;
  ctx.fillRect(mx(hx), sy + Math.round(hy), 1, 1);
}

function drawEmote(ctx, cx, bottom, ch) {
  const x = Math.round(cx - 4), y = bottom - 10;
  ctx.fillStyle = '#1d1420';
  ctx.fillRect(x - 1, y - 1, 11, 10); ctx.fillRect(x + 3, y + 9, 3, 1); ctx.fillRect(x + 4, y + 10, 1, 1);
  ctx.fillStyle = '#fff4e0';
  ctx.fillRect(x, y, 9, 8); ctx.fillRect(x + 4, y + 8, 1, 1);
  if (ch === '♥') {
    ctx.fillStyle = '#ff4d6d';
    ctx.fillRect(x + 2, y + 2, 2, 2); ctx.fillRect(x + 5, y + 2, 2, 2); ctx.fillRect(x + 2, y + 3, 5, 2); ctx.fillRect(x + 3, y + 5, 3, 1); ctx.fillRect(x + 4, y + 6, 1, 1);
  } else if (ch === '~') {
    // gotitas de sudor (jadeando)
    ctx.fillStyle = '#7fd0ff';
    ctx.fillRect(x + 2, y + 2, 1, 2); ctx.fillRect(x + 5, y + 3, 1, 2); ctx.fillRect(x + 4, y + 5, 2, 1);
  } else drawText(ctx, ch, x + 3, y + 1, ch === '!' ? '#ff4d6d' : '#3d5c9c');
}

function drawFeather(ctx, x, y, landed) {
  // plumita gris con la punta oscura
  const P = (a, b, c) => { ctx.fillStyle = c; ctx.fillRect(x + a, y + b, 1, 1); };
  if (landed) {
    for (let i = 0; i < 5; i++) P(i, 0, i < 4 ? '#c9c0b0' : '#6b5a4e');
    P(1, -1, '#e9e3d6'); P(2, -1, '#e9e3d6'); P(5, 0, '#8a7a6a');
  } else {
    for (let i = 0; i < 5; i++) P(0, i, i < 4 ? '#c9c0b0' : '#6b5a4e');
    P(1, 1, '#e9e3d6'); P(1, 2, '#e9e3d6'); P(0, 5, '#8a7a6a');
  }
}
