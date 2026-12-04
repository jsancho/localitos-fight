'use strict';
// =====================================================================
//  LOCALITO'S FIGHT · lógica del combate, menús y bucle principal
// =====================================================================

const cv = document.getElementById('juego');
const ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;

const G = 0.4, MINX = 14, MAXX = MUNDO - 14;
const SALTO_EXTRA = 1.12;   // todos saltan un poco más que su valor de la ficha
// el modo batalla (pequeños contra mayores) solo aparece si hay personajes en los dos equipos
const HAY_BATALLA = PERSONAJES.some(p => p.pequeno) && PERSONAJES.some(p => !p.pequeno);
const OPCIONES = () => (HAY_BATALLA ? 4 : 2);
const SEL_COLS = 6;
// Rejilla de elegir: los normales arriba y una fila especial abajo (los secretos y los que vendrán).
// s.i sigue siendo el índice en PERSONAJES; los huecos de "próximamente" van detrás (PERSONAJES.length + k)
const NORMALES = PERSONAJES.map((p, i) => i).filter(i => !PERSONAJES[i].secreto);
const ESPECIALES = [...PERSONAJES.map((p, i) => i).filter(i => PERSONAJES[i].secreto), ...BLOQUEADOS.map((n, k) => PERSONAJES.length + k)];
const ORDEN_SEL = [...NORMALES, ...ESPECIALES];
const FILAS_NORMALES = Math.ceil(NORMALES.length / SEL_COLS);
function casilla(i) {   // [columna (puede ser fraccionaria para centrar), fila]
  let k = NORMALES.indexOf(i);
  if (k >= 0) return [k % SEL_COLS, Math.floor(k / SEL_COLS)];
  k = ESPECIALES.indexOf(i);
  const fila = Math.floor(k / SEL_COLS), enFila = Math.min(SEL_COLS, ESPECIALES.length - fila * SEL_COLS);
  return [k % SEL_COLS + (SEL_COLS - enFila) / 2, FILAS_NORMALES + fila];
}
// Desbloqueo de los secretos: cada uno se abre al terminar sus combates (ficha 'desbloqueo'; se guarda en el navegador)
const Desbloqueo = {
  get combates() { try { return +(localStorage.getItem('localitos_combates') || 0); } catch (e) { return 0; } },
  suma() { try { localStorage.setItem('localitos_combates', this.combates + 1); } catch (e) {} },
  faltan(p) { return Math.max(0, (p.desbloqueo || 3) - this.combates); },
  abierto(p) { return this.forzado || this.faltan(p) === 0; },
  forzado: false,
};
const disponible = i => i < PERSONAJES.length && (!PERSONAJES[i].secreto || Desbloqueo.abierto(PERSONAJES[i]));
const ESC_COLS = 3;   // columnas de la rejilla de elegir escenario   // columnas de la rejilla de elegir luchador

const ATAQUES = {
  punyo:  { nombre: 'punyo',  ini: 4, act: 4, rec: 9,  dmg: 5, alc: 38, alto: -68, h: 18, stun: 13, emp: 1.8, energia: 7 },
  patada: { nombre: 'patada', ini: 7, act: 5, rec: 14, dmg: 8, alc: 50, alto: -44, h: 22, stun: 17, emp: 3.2, energia: 9 },
  // agachado: el puñetazo da a media altura; la barrida va a ras de suelo, tira al rival y solo se para cubriéndose agachado
  punyoBajo:  { nombre: 'punyoBajo',  ini: 3, act: 4, rec: 8,  dmg: 4, alc: 40, alto: -32, h: 18, stun: 12, emp: 1.6, energia: 6, bajo: true },
  patadaBaja: { nombre: 'patadaBaja', ini: 6, act: 5, rec: 16, dmg: 7, alc: 60, alto: -10, h: 16, stun: 18, emp: 2, energia: 9, bajo: true, barre: true },
};

// ---------------------------------------------------------------------
//  Teclado
// ---------------------------------------------------------------------
const teclas = new Set(), pulsadas = new Set();
const SIN_SCROLL = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash'];
// El mando a distancia de la tele (Fire TV...) a veces manda las teclas sin "code", o con nombres propios
const TECLA_TELE = { MediaPlayPause: 'KeyP', MediaPlay: 'KeyP', MediaPause: 'KeyP', GoBack: 'Escape', BrowserBack: 'Escape', Select: 'Enter', Accept: 'Enter' };
const TECLA_KEY = { ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', Enter: 'Enter', ' ': 'Space', Escape: 'Escape', Backspace: 'Backspace' };
const codigoTecla = e => TECLA_TELE[e.key] || e.code || TECLA_KEY[e.key] || ({ 13: 'Enter', 23: 'Enter', 4: 'Escape', 179: 'KeyP' })[e.keyCode] || e.key;
addEventListener('keydown', e => {
  const c = codigoTecla(e);
  if (SIN_SCROLL.includes(c) || TECLA_TELE[e.key]) e.preventDefault();
  if (!e.repeat) pulsadas.add(c);
  teclas.add(c);
  iniciaAudio();
});
addEventListener('keyup', e => teclas.delete(codigoTecla(e)));
addEventListener('blur', () => teclas.clear());

const MANDOS = [
  { izq: ['KeyA'], der: ['KeyD'], arr: ['KeyW'], aba: ['KeyS'], pun: ['KeyF'], pat: ['KeyG'], esp: ['KeyH'], sup: ['KeyJ'] },
  { izq: ['ArrowLeft'], der: ['ArrowRight'], arr: ['ArrowUp'], aba: ['ArrowDown'], pun: ['Comma'], pat: ['Period'], esp: ['Slash'], sup: ['ShiftRight'] },
];
function leeMando(m) {
  const r = {};
  for (const k in m) { r[k] = m[k].some(c => teclas.has(c)); r[k + 'P'] = m[k].some(c => pulsadas.has(c)); }
  return r;
}
function mezcla(a, b) { const r = {}; for (const k in a) r[k] = a[k] || b[k]; return r; }
const NADA = (() => { const r = {}; for (const k in MANDOS[0]) { r[k] = false; r[k + 'P'] = false; } return r; })();
// textos de ayuda según con qué se juega
const CONTROL = () => (Mandos.hayMando ? 'mando' : Mandos.tactil ? 'tactil' : Mandos.tele ? 'mando' : 'teclado');
const PULSA = () => ({ tactil: 'TOCA PUÑO', mando: 'PULSA A', teclado: 'PULSA ENTER' })[CONTROL()];
const AYUDA_MENU = () => ({ tactil: 'CRUCETA ELEGIR · PUÑO ACEPTAR · X VOLVER', mando: 'CRUCETA ELEGIR · A ACEPTAR · B VOLVER', teclado: 'FLECHAS ELEGIR · F O ENTER ACEPTAR · G VOLVER' })[CONTROL()];
const confirmar = () => ['Enter', 'Space', 'KeyF', 'Comma'].some(c => pulsadas.has(c));

// ---------------------------------------------------------------------
//  Estado global
// ---------------------------------------------------------------------
const J = {
  fase: 'titulo', faseT: 0, frames: 0,
  modo: 1, menuSel: 0, escenario: 0, tipo: 'libre', bat: null, portada: null,
  sel: [{ i: 0, ok: false }, { i: Math.min(1, PERSONAJES.length - 1), ok: false }], selPaso: 0,
  luch: [], proj: [], part: [], textos: [], clones: [], chispas: [], polvo: [], carteles: [], ondas: [], flash: null, bolas: [], disco: null, cajas: [], cajaT: 240,
  ronda: 1, tiempo: 60, victorias: [0, 0],
  anuncio: null, superFlash: null, temblor: 0, parada: 0, ganador: -1,
  cam: (MUNDO - ANCHO) / 2, pausa: false, demo: null, frase: '',
};

// ---------------------------------------------------------------------
//  Luchador
// ---------------------------------------------------------------------
class Luchador {
  constructor(p, lado, cpu) {
    this.p = p; this.lado = lado; this.cpu = cpu ? new CPU() : null;
    this.energia = 0;
    this.reset();
  }
  reset() {
    this.x = MUNDO / 2 + (this.lado === 0 ? -70 : 70); this.y = SUELO;
    this.vx = 0; this.vy = 0; this.mira = this.lado === 0 ? 1 : -1;
    this.vida = 100; this.vidaRoja = 100;
    this.estado = 'quieto'; this.t = 0; this.tAnim = 0; this.ataque = null; this.aereo = false; this.golpeo = false;
    this.stun = 0; this.cdEsp = 0; this.flash = 0; this.pared = 0; this.combo = 0; this.yaEscalo = false; this.tiembla = 0; this.aterriza = 0; this.voltereta = false; this.gira = 0; this.mareo = 0; this.chocolate = 0; this.baila = 0; this.dobleHecho = false; this.bloqBajo = false; this.invisible = 0; this.farolaX = null;
  }
  get enSuelo() { return this.y >= SUELO - 0.01; }
  get s() { return this.p.escala; }
  get agachado() { return this.estado === 'agacha' || (this.estado === 'bloquea' && this.bloqBajo) || (this.estado === 'ataque' && this.ataque.bajo); }
  get alto() { return (77 * this.s + 38) * (this.agachado ? 0.5 : 1); }   // en cuclillas: lo que vuela por arriba pasa de largo

  fases(a) {
    const r = this.p.rapidez;
    const ini = Math.max(2, Math.round(a.ini * r)), act = a.act, rec = Math.max(4, Math.round(a.rec * r));
    return { ini, act, rec, total: ini + act + rec };
  }

  actualiza(inp, rival) {
    this.t++; this.tAnim++;
    if (this.cdEsp > 0) this.cdEsp--;
    if (this.flash > 0) this.flash--;
    if (this.aterriza > 0) this.aterriza--;
    if (this.gira > 0) this.gira--;
    if (this.mareo > 0) this.mareo--;
    if (this.chocolate > 0) this.chocolate--;
    if (this.baila > 0) this.baila--;
    if (this.invisible > 0 && --this.invisible === 0) { bolaFuego(this.x, this.y - 50, 30, 0, ['#ffffff', '#e8e8e0', '#c8c8c0', '#a8a8a0', '#8a8a88', '#7a7a78']); texto('¡YA ESTOY AQUÍ!', this.x, this.y - this.alto - 10, '#ffe83a', 2); }
    // la barra roja baja despacio detrás de la amarilla
    if (this.vidaRoja > this.vida && (this.estado !== 'golpe' || this.vidaRoja - this.vida > 30)) this.vidaRoja = Math.max(this.vida, this.vidaRoja - 0.6);
    const dir = (inp.der ? 1 : 0) - (inp.izq ? 1 : 0);

    switch (this.estado) {
      case 'ko': break;
      case 'gana':
        if (this.enSuelo && this.t % 40 === 0) this.vy = -4.5;
        break;
      case 'golpe':
        if (--this.stun <= 0 && this.enSuelo) this.cambia('quieto');
        break;
      case 'ataque': {
        const f = this.fases(this.ataque);
        if (this.t === f.ini) SONIDO.aire();
        if (this.t >= f.ini && this.t < f.ini + f.act && !this.golpeo) this.compruebaGolpe(rival);
        if (!this.aereo && this.ataque === ATAQUES.patada && this.t === f.ini) this.vx = this.mira * 0.8;
        if (this.ataque.barre && this.t === f.ini) this.vx = this.mira * 1.6;   // la barrida resbala un poco hacia delante
        if (!this.aereo) this.vx *= 0.8;
        if (this.t >= f.total) this.cambia(this.enSuelo ? 'quieto' : 'salto');
        break;
      }
      case 'especial':
        this.vx = 0;
        if (this.t === 8) PODERES[this.p.id].especial(this);
        if (this.t >= Math.round(24 * this.p.rapidez) + 6) this.cambia('quieto');
        break;
      case 'super':
        this.vx = 0;
        if (this.t >= 30) this.cambia('quieto');
        break;
      case 'escala':
        this.escalada(inp);
        break;
      case 'calvo': { // Capitán Cazalla enseña el culo
        this.vx = 0;
        const culoX = this.x + this.mira * 26 * this.s, culoY = this.y - 58 * this.s;
        if (this.t === 18) {
          texto('¡TACHÁN!', this.x, this.y - this.alto - 50, '#ffe066', 4);
          J.temblor = 16; destello('#fff6c0', 12);
          const d = Math.abs(rival.x - this.x);
          if (d < 230 && Math.sign(rival.x - this.x) === this.mira) {
            golpear(this, rival, 18, 80, 4, { origen: this.x, area: true, energia: 0, x: rival.x, y: rival.y - rival.alto + 10 });
            texto('¡PUAJ!', rival.x, rival.y - rival.alto - 16, '#9be564', 5);
            rival.mareo = 100;
          }
        }
        // ondas de peste verde que salen del culo
        if (this.t >= 18 && this.t < 70 && this.t % 8 === 2) onda(culoX, culoY, 200, '#9be564', 3, 4);
        if (this.t >= 18 && this.t < 70 && this.t % 3 === 0) chispasSueltas(culoX, culoY, ['#9be564', '#c8f08a', '#6ab04c'], 3, 2.5, 2);
        if (this.t >= 80) this.cambia('quieto');
        break;
      }
      case 'baila': { // Víctor rapea / Teresa baila en la discoteca
        this.vx = 0;
        if (this.t >= this.bailaT) this.cambia('quieto');
        break;
      }
      case 'guerrero': { // Joan se transforma en superguerrero, carga y embiste
        if (this.t < 45) {
          this.vx = 0;
          if (this.t % 4 === 0) chispasSueltas(this.x + (Math.random() - 0.5) * 40, this.y - Math.random() * this.alto, ['#fff6a0', '#ffd23f', '#ffffff'], 3, 2, 2);
          if (this.t % 6 === 0) onda(this.x, this.y - this.alto / 2, 70, '#ffd23f', 2, 4);
          J.temblor = Math.max(J.temblor, 3);
          if (this.t === 20) { texto('¡SUPERGUERRERO!', this.x, this.y - this.alto - 30, '#ffe066', 3); destello('#fff6a0', 10); }
        } else if (this.t < 85 && !this.golpeG) {
          this.x += this.mira * 9;
          if (this.t % 2 === 0) J.part.push({ x: this.x - this.mira * 20, y: this.y - 20 - Math.random() * this.alto * 0.8, vx: -this.mira * 2, vy: 0, vida: 14, col: pick(['#ffd23f', '#fff6a0', '#ffffff']), tam: 3 });
          if (Math.abs(rival.x - this.x) < 46) {
            this.golpeG = true; this.t = 85;
            golpear(this, rival, 27, 60, 10, { origen: this.x, lanza: true, area: true, energia: 0, x: rival.x, y: rival.y - 50 });
            J.temblor = 26; destello('#fff6a0', 14);
            bolaFuego(rival.x, rival.y - 50, 60, 0, ['#ffffff', '#fffad0', '#fff06a', '#ffd23f', '#ffb000', '#fff6c0']);
            onda(rival.x, rival.y - 50, 200, '#ffd23f', 6, 7); onda(rival.x, rival.y - 50, 130, '#ffffff', 4, 5);
            chispasSueltas(rival.x, rival.y - 50, ['#ffffff', '#ffd23f', '#fff6a0'], 160, 8, 2);
            texto('¡KAPUM!', rival.x, rival.y - rival.alto - 30, '#ffe066', 5);
          }
        } else if (this.t >= 100) this.cambia('quieto');
        break;
      }
      case 'acro': { // Nico: tres volteretas seguidas hacia el rival, golpeando al caer
        const fase = this.t % 22, n = Math.floor(this.t / 22);
        this.x += this.mira * 5.2;
        this.y = SUELO - Math.sin(fase / 22 * Math.PI) * 70;
        if (fase === 0 && n > 0) {
          polvo(this.x, SUELO);
          if (Math.abs(rival.x - this.x) < 60) {
            golpear(this, rival, 9, 26, 5, { origen: this.x, area: true, energia: 0, x: rival.x, y: rival.y - 50, lanza: n === 3 });
            onda(rival.x, rival.y - 50, 90, '#8ab8ff', 4, 5); J.temblor = 12;
            texto(['¡HOP!', '¡TOMA!', '¡GG!'][n - 1], rival.x, rival.y - rival.alto - 16, '#8ab8ff', 3);
          }
        }
        if (n >= 3) { this.y = SUELO; this.cambia('quieto'); }
        break;
      }
      case 'moto': { // vehículo que llega desde detrás y atropella al rival (moto, rodillo, camión...)
        this.vx = 0;
        const c = this.coche;
        if (this.t === 1) this.coche = { x: this.x - this.mira * 300, golpe: false };
        else if (c) {
          c.x += this.mira * 12;
          if (this.t % 2 === 0) J.part.push({ x: c.x - this.mira * 56, y: SUELO - 10 - Math.random() * 8, vx: -this.mira * 2, vy: -0.4, vida: 22, col: pick(['#8a8a96', '#5a5a66', '#c8c8d4']), tam: 3 });
          if (!c.golpe && Math.abs(rival.x - c.x) < 50) {
            c.golpe = true;
            golpear(this, rival, 26, 60, 12, { origen: c.x - this.mira * 80, lanza: true, area: true, energia: 0, x: rival.x, y: rival.y - 40 });
            J.temblor = 26; destello('#ffffff', 12); onda(rival.x, rival.y - 30, 200, '#ff8a1a', 5, 7);
            chispasSueltas(rival.x, rival.y - 30, ['#ff8a1a', '#ffffff', '#ffe03a', '#2e2e36'], 150, 8, 2);
            texto(this.veh?.txt || '¡BRRRUM!', rival.x, rival.y - rival.alto - 30, '#ff9f1c', 5);
          }
          if (Math.abs(c.x - this.x) > 700) { this.coche = null; this.cambia('quieto'); }
        }
        if (this.t > 120) { this.coche = null; this.cambia('quieto'); }
        break;
      }
      case 'escopeta': { // Prosikito: saca la escopeta de caza y dispara dos veces al rival
        this.vx = 0;
        if (this.t < 16) this.mira = Math.sign(rival.x - this.x) || this.mira;
        if (this.t === 22 || this.t === 52) {
          const bx = this.x + this.mira * 60 * this.s, by = this.y - 72 * this.s;
          const dy = (rival.y - 55) - by, dx = Math.abs(rival.x - bx) || 1;
          for (let i = 0; i < 6; i++) {
            const a = Math.atan2(dy, dx) + (i - 2.5) * 0.07;
            J.proj.push({ tipo: 'perdigon', duenyo: this, x: bx, y: by, vx: this.mira * Math.cos(a) * 11, vy: Math.sin(a) * 11, g: 0, r: 5, dmg: 2.2, stun: 14, emp: 1.5, vida: 60 });
          }
          bolaFuego(bx + this.mira * 4, by, 22, 0); chispasSueltas(bx, by, ['#ffffff', '#ffe03a', '#ff9a00'], 30, 5, 2);
          J.temblor = 10; SONIDO.boom(); texto('¡PAM!', bx, by - 20, '#ffe03a', 4);
          this.vx = -this.mira * 3;   // retroceso
        }
        if (this.t >= 80) this.cambia('quieto');
        break;
      }
      case 'farola': { // El Poti: aparece una farola, se sube, tira piedras desde arriba y se tira encima del rival
        this.vx = 0; this.vy = 0;
        const arriba = SUELO - 64;
        if (this.t === 1) { this.farolaX = this.x - this.mira * 12; this.x0farola = this.x; texto('¡A LA FAROLA!', this.x, this.y - 140, '#e0dace', 3); }
        if (this.t > 16 && this.t <= 60) { this.y = SUELO - (arriba < SUELO ? (SUELO - arriba) * (this.t - 16) / 44 : 0); this.x = this.farolaX + this.mira * 10; }
        if (this.t === 64) texto('¡DESDE AQUÍ SE VE TODO!', this.x, this.y - this.alto - 20, '#ffe066', 2);
        if ([70, 82, 94].includes(this.t)) {
          const dx = rival.x - this.x, tvuelo = 26;
          J.proj.push({ tipo: 'piedra', v: this.t % 2, duenyo: this, x: this.x + this.mira * 14, y: this.y - 90, vx: dx / tvuelo, vy: ((rival.y - 50) - (this.y - 90) - 0.5 * 0.25 * tvuelo * tvuelo) / tvuelo, g: 0.25, r: 10, dmg: 4, stun: 16, txt: '¡TOC!' });
        }
        if (this.t === 108) { // salta encima del rival
          this.mira = Math.sign(rival.x - this.x) || this.mira;
          this.vaX = (rival.x - this.x) / 26; texto('¡ALLÁ VOY!', this.x, this.y - this.alto - 20, '#ffe066', 3);
        }
        if (this.t > 108) {
          const k = this.t - 108;
          this.x += this.vaX; this.y = Math.min(SUELO, arriba - 30 * Math.sin(Math.min(1, k / 26) * Math.PI) + (SUELO - arriba) * Math.min(1, k / 26));
          if (k >= 26 || this.y >= SUELO) {
            this.y = SUELO; polvo(this.x, SUELO); J.temblor = 18;
            if (Math.abs(rival.x - this.x) < 55) {
              golpear(this, rival, 14, 50, 9, { origen: this.x, lanza: true, area: true, energia: 0, x: rival.x, y: rival.y - 60 });
              onda(rival.x, rival.y - 40, 160, '#e0dace', 5, 6); texto('¡PLANCHAZO!', rival.x, rival.y - rival.alto - 30, '#ffe066', 4);
            }
            this.farolaX = null; this.cambia('quieto');
          }
        }
        break;
      }
      case 'pollo': { // Edgar: disfrazado de pollo gigante, corre hacia el rival y le da picotazos
        if (this.t === 1) { bolaFuego(this.x, this.y - 50, 44, 0, ['#ffffff', '#f8f4e8', '#ece6d8', '#d0c8b8', '#ffe080', '#ffffff']); texto('¡COCOROCÓÓÓ!', this.x, this.y - 150, '#ffb030', 3); destello('#ffffff', 6); }
        if (this.t < 20) this.vx = 0;
        else if (this.t < 150) {
          this.mira = Math.sign(rival.x - this.x) || this.mira;
          const d = Math.abs(rival.x - this.x);
          this.vx = d > 40 ? this.mira * 4.5 : 0;
          if (d < 58 && this.t % 14 === 0) {
            golpear(this, rival, 4, 24, 2, { origen: this.x, area: true, energia: 0, x: rival.x, y: rival.y - 70, lanza: this.t >= 136 });
            texto(pick(['¡PICOTAZO!', '¡CO-CO!', '¡TOMA ALITA!', '¡PÍO!']), rival.x, rival.y - rival.alto - 14, '#ffb030', 3);
            chispasSueltas(rival.x, rival.y - 70, ['#ffffff', '#ece6d8', '#ffb030'], 24, 4, 2); J.temblor = 6;
          }
          if (this.t % 6 === 0) J.part.push({ x: this.x - this.mira * 20, y: this.y - 50 - Math.random() * 40, vx: -this.mira, vy: 0.6, vida: 30, col: pick(['#ffffff', '#ece6d8']), tam: 3 });   // plumas
        } else { this.vx = 0; if (this.t >= 160) this.cambia('quieto'); }
        break;
      }
      case 'borracho': { // Timpi: se convierte en el niño rumano y va dando tumbos y golpes de borracho
        if (this.t === 1) { texto('¡EL NIÑO RUMANO!', this.x, this.y - 150, '#ff6a5a', 3); destello('#ff6a5a', 6); }
        this.mira = Math.sign(rival.x - this.x) || this.mira;
        const d = Math.abs(rival.x - this.x);
        this.vx = (d > 36 ? this.mira * 2.6 : 0) + Math.sin(this.t * 0.17) * 2.2;   // va haciendo eses
        if (this.t % 25 === 0) texto(pick(['¡HIC!', '¡OTRA RONDA!', '¡TE QUIERO, TÍO!', '¡HIC!']), this.x, this.y - this.alto - 20, '#fff6c0', 2);
        if (d < 60 && this.t % 18 === 9) {
          golpear(this, rival, 4.5, 26, 3, { origen: this.x, area: true, energia: 0, x: rival.x, y: rival.y - 60 - Math.random() * 20, lanza: this.t >= 150 });
          texto(pick(['¡ZASCA!', '¡PUM!', '¡HIC!', '¡TOMA!']), rival.x, rival.y - rival.alto - 10, '#ff6a5a', 3); J.temblor = 8;
          rival.mareo = Math.max(rival.mareo, 40);
        }
        if (this.t >= 170) this.cambia('quieto');
        break;
      }
      case 'masaje': { // Silver: se planta detrás del rival y le da un masaje de cinco golpes
        this.vx = 0;
        if (this.t === 10) { this.x = rival.x - rival.mira * 30; this.mira = Math.sign(rival.x - this.x) || 1; destello('#ffffff', 6); texto('¡A LA CAMILLA!', this.x, this.y - this.alto - 20, '#d8d8e8', 3); }
        if (this.t > 20 && this.t % 12 === 0 && this.t <= 80) {
          golpear(this, rival, 5, 30, 0.5, { origen: this.x, area: true, energia: 0, x: rival.x, y: rival.y - 60, lanza: this.t === 80 });
          texto(pick(['¡CRAC!', '¡CRIC!', '¡CRAC!', '¡ESTIRA!']), rival.x, rival.y - rival.alto - 10, '#ffffff', 3); J.temblor = 8;
          chispasSueltas(rival.x, rival.y - 60, ['#ffffff', '#d8d8e8', '#ffe0c0'], 30, 4, 2);
        }
        if (this.t > 95) this.cambia('quieto');
        break;
      }
      case 'f1': { // Alba: aparece un Fórmula 1 a toda velocidad desde detrás y atropella al rival
        this.vx = 0;
        const c = this.coche;
        if (this.t === 1) this.coche = { x: this.x - this.mira * 300, golpe: false };
        else if (c) {
          c.x += this.mira * 13;
          if (this.t % 2 === 0) J.part.push({ x: c.x - this.mira * 60, y: SUELO - 6 - Math.random() * 10, vx: -this.mira * 2, vy: -0.3, vida: 20, col: pick(['#d8d8e0', '#a8a8b0', '#ffffff']), tam: 3 });
          if (!c.golpe && Math.abs(rival.x - c.x) < 50) {
            c.golpe = true;
            golpear(this, rival, 26, 60, 12, { origen: c.x - this.mira * 80, lanza: true, area: true, energia: 0, x: rival.x, y: rival.y - 40 });
            J.temblor = 26; destello('#ffffff', 12); onda(rival.x, rival.y - 30, 200, '#ff3a3a', 5, 7);
            chispasSueltas(rival.x, rival.y - 30, ['#ff3a3a', '#ffffff', '#ffe03a', '#2e2e36'], 150, 8, 2);
            texto('¡BRUUUM!', rival.x, rival.y - rival.alto - 30, '#ff5a4a', 5);
          }
          if (Math.abs(c.x - this.x) > 700) { this.coche = null; this.cambia('quieto'); }
        }
        if (this.t > 120) { this.coche = null; this.cambia('quieto'); }
        break;
      }
      case 'laterales': { // Marco: volteretas laterales (ruedas) cruzando hacia el rival
        const fase = this.t % 18, n = Math.floor(this.t / 18);
        this.x += this.mira * 6;
        this.y = SUELO - Math.sin(fase / 18 * Math.PI) * 26;
        if (fase === 9 && Math.abs(rival.x - this.x) < 55) {
          golpear(this, rival, 7, 22, 4, { origen: this.x, area: true, energia: 0, x: rival.x, y: rival.y - 50, lanza: n === 3 });
          onda(rival.x, rival.y - 50, 80, '#ff9a00', 3, 5); J.temblor = 10;
          texto(['¡RUEDA!', '¡OTRA!', '¡Y OTRA!', '¡TOMA!'][n] || '¡TOMA!', rival.x, rival.y - rival.alto - 14, '#ffb03a', 3);
        }
        if (n >= 4) { this.y = SUELO; this.cambia('quieto'); }
        break;
      }
      case 'patines': { // Ferran: se calza los patines y va girando a toda velocidad contra el rival
        if (this.t < 14) { this.vx = 0; }
        else if (this.t < 80 && !this.golpePat) {
          this.x += this.mira * 7.5;
          if (this.t % 3 === 0) J.part.push({ x: this.x - this.mira * 14, y: SUELO - 2, vx: -this.mira * 1.5, vy: -0.5, vida: 18, col: pick(['#ff4a9a', '#ffffff', '#ffa0d0', '#d8d8d0']), tam: 2 });
          if (this.t % 10 === 0) onda(this.x, this.y - this.alto / 2, 60, '#ffa0d0', 2, 4);
          if (Math.abs(rival.x - this.x) < 50) {
            this.golpePat = true; this.t = 80;
            golpear(this, rival, 25, 60, 9, { origen: this.x, lanza: true, area: true, energia: 0, x: rival.x, y: rival.y - 50 });
            J.temblor = 24; destello('#ffa0d0', 12); onda(rival.x, rival.y - 50, 180, '#ff4a9a', 5, 7); onda(rival.x, rival.y - 50, 120, '#ffffff', 4, 5);
            chispasSueltas(rival.x, rival.y - 50, ['#ff4a9a', '#ffa0d0', '#ffffff', '#c4c4d0'], 140, 8, 2);
            texto('¡PIRUETAZO!', rival.x, rival.y - rival.alto - 30, '#ffa0d0', 4);
          }
        } else if (this.t >= 95) this.cambia('quieto');
        this.vx = 0;
        break;
      }
      default: { // quieto, anda, salto, bloquea
        if (this.enSuelo) {
          // si el rival pasa al otro lado, se da la vuelta (se le ve un momento de espaldas)
          const nueva = rival.x > this.x ? 1 : -1;
          if (nueva !== this.mira) this.gira = 10;
          this.mira = nueva;
        }
        if (inp.supP && this.energia >= 100 && this.enSuelo) { this.lanzaSuper(); break; }
        if (inp.espP && this.cdEsp === 0 && this.enSuelo) { this.cambia('especial'); this.cdEsp = 55; SONIDO.especial(); break; }
        const abajo = inp.aba && this.enSuelo;
        if (inp.punP) { this.empiezaAtaque(abajo ? ATAQUES.punyoBajo : ATAQUES.punyo); break; }
        if (inp.patP) { this.empiezaAtaque(abajo ? ATAQUES.patadaBaja : ATAQUES.patada); break; }
        if (this.enSuelo) {
          const atras = dir && dir === -this.mira;
          this.bloqBajo = false;
          if (inp.aba && atras) { this.cambia('bloquea', true); this.bloqBajo = true; this.vx = 0; }   // abajo + atrás: cubrirse agachado
          else if (inp.aba) { this.cambia('agacha', true); this.vx = 0; }                            // abajo: agacharse
          // tirar hacia atrás (alejándose del rival) también es defenderse, retrocediendo despacio
          else if (atras && !inp.arr) { this.cambia('bloquea', true); this.vx = dir * this.p.velocidad * 0.55; }
          else if (inp.arr) {
            this.vy = -this.p.salto * SALTO_EXTRA; this.vx = dir * this.p.velocidad * 0.95; this.cambia('salto');
            this.voltereta = dir !== 0 && dir === this.mira; this.dobleHecho = false;
            this.yaEscalo = false; polvo(this.x, SUELO); SONIDO.salto();
          } else { this.vx = dir * this.p.velocidad; this.cambia(dir ? 'anda' : 'quieto', true); }
        } else {
          // doble salto: pulsar arriba otra vez en el aire
          if (inp.arrP && !this.dobleHecho && this.estado === 'salto' && this.t > 3) {
            this.dobleHecho = true;
            this.vy = -this.p.salto * SALTO_EXTRA * 0.75; this.vx = dir ? dir * this.p.velocidad * 0.95 : this.vx;
            this.cambia('salto'); this.voltereta = true;
            onda(this.x, this.y - 6, 40, '#ffffff', 2, 3); chispasSueltas(this.x, this.y - 4, ['#ffffff', '#e8e8f0'], 10, 2, 2); SONIDO.salto();
          }
          this.vx = Math.max(-3, Math.min(3, this.vx + dir * 0.12));
          // Valero se agarra a las paredes del olivar y trepa
          if (this.p.trepa && ((this.x <= MINX + 1 && inp.izq) || (this.x >= MAXX - 1 && inp.der))) {
            this.pared = this.x <= MINX + 1 ? -1 : 1;
            this.cambia('escala'); this.vx = 0; this.vy = 0;
            if (!this.yaEscalo) { texto('¡ESCALADA!', this.x, this.y - this.alto - 8, '#ffe066'); this.yaEscalo = true; }
          }
        }
      }
    }
    this.fisica();
  }

  escalada(inp) {
    this.mira = -this.pared;
    const hacia = this.pared < 0 ? inp.izq : inp.der, fuera = this.pared < 0 ? inp.der : inp.izq;
    if (inp.punP || inp.patP) {
      this.vx = -this.pared * 3.5; this.vy = -4;
      this.empiezaAtaque(ATAQUES.patada);
      texto('¡SALTO DE ESCALADOR!', this.x - this.pared * 40, this.y - this.alto - 8, '#ffe066');
    } else if (fuera) {
      this.vx = -this.pared * 3.8; this.vy = -7; this.cambia('salto');
    } else if (inp.arr) {
      this.y = Math.max(SUELO - 150, this.y - 1.5); this.tAnim++;
    } else {
      this.y += hacia ? 0.3 : 1.5;
    }
    if (this.y >= SUELO) { this.y = SUELO; this.cambia('quieto'); }
  }

  fisica() {
    if (!['escala', 'acro', 'laterales', 'farola'].includes(this.estado)) {
      const estabaEnAire = !this.enSuelo;
      if (!this.enSuelo || this.vy < 0) this.vy += G;
      this.x += this.vx; this.y += this.vy;
      if (this.y >= SUELO) {
        this.y = SUELO; this.vy = 0;
        if (estabaEnAire) { polvo(this.x, SUELO); if (this.estado === 'salto' || this.aereo) this.aterriza = 6; }
        if (this.estado === 'salto') this.cambia('quieto');
        if (this.estado === 'ataque' && this.aereo) this.cambia('quieto');
        if (['golpe', 'ko'].includes(this.estado)) this.vx *= 0.8;
      }
    }
    this.x = Math.max(MINX, Math.min(MAXX, this.x));
  }

  cambia(e, mantener) {
    if (mantener && this.estado === e) return;
    this.estado = e; this.t = 0;
  }
  empiezaAtaque(a) { this.ataque = a; this.golpeo = false; this.aereo = !this.enSuelo; this.cambia('ataque'); }

  cajaAtaque() {
    const a = this.ataque, s = this.s;
    const alto = this.aereo ? (a === ATAQUES.patada ? -28 : -64) : a.alto;
    const x0 = this.x + this.mira * 6 * s, x1 = this.x + this.mira * (this.aereo && a === ATAQUES.patada ? 42 : a.alc) * s;
    return { x: Math.min(x0, x1), y: this.y + (alto - a.h / 2) * s, w: Math.abs(x1 - x0), h: a.h * s };
  }
  cajaCuerpo() {
    if (this.estado === 'ko' || this.invisible > 0) return { x: 0, y: -999, w: 0, h: 0 };   // Salva invisible: nada le toca
    const s = this.s;
    return { x: this.x - 16 * s, y: this.y - this.alto, w: 32 * s, h: this.alto };
  }
  compruebaGolpe(rival) {
    if (choca(this.cajaAtaque(), rival.cajaCuerpo())) {
      this.golpeo = true;
      const a = this.ataque, caja = this.cajaAtaque();
      golpear(this, rival, a.dmg * this.p.fuerza, a.stun, a.emp, { origen: this.x, energia: a.energia, y: caja.y + caja.h / 2, x: this.mira > 0 ? caja.x + caja.w : caja.x, bajo: a.bajo, lanza: a.barre });
    }
  }
  lanzaSuper() {
    this.energia = 0;
    this.cambia('super');
    J.superFlash = { t: 55, f: this };
    SONIDO.super();
  }

  // Qué fotograma del sprite toca ahora
  fotograma() {
    const e = this.estado, p = this.p;
    if (this.gira > 0 && ['quieto', 'anda'].includes(e)) return [this.gira > 5 ? 'giraA' : 'giraB', 0];
    switch (e) {
      case 'anda': {
        let fr = Math.floor(this.tAnim / 4) % 8;
        if (Math.sign(this.vx) !== this.mira) fr = 7 - fr;
        return ['anda', fr];
      }
      case 'salto': return [this.vy < -2.2 ? 'subida' : this.vy < 1.6 ? 'cumbre' : 'bajada', 0];
      case 'bloquea': return [this.bloqBajo ? 'bloqueaBajo' : 'bloquea', 0];
      case 'agacha': return ['agacha', 0];
      case 'ataque': {
        if (this.aereo) return [this.ataque === ATAQUES.patada ? 'patadaAire' : 'punyoAire', 0];
        const f = this.fases(this.ataque);
        const fr = this.t < f.ini ? 0 : this.t < f.ini + f.act ? 1 : this.t < f.ini + f.act + 4 ? 2 : 3;
        return [this.ataque.nombre, fr];
      }
      case 'especial': case 'super': return ['lanza', this.t < 8 ? 0 : 1];
      case 'golpe': return ['golpe', this.t < 7 ? 0 : 1];
      case 'ko': return [this.enSuelo && this.t > 4 ? 'tumbado' : 'golpe', 0];
      case 'gana': return ['gana', Math.floor(this.t / 12) % 2];
      case 'escala': return ['escala', Math.floor(this.tAnim / 10) % 2];
      case 'calvo': return ['calvo', 0];
      case 'patines': return this.t < 14 ? ['lanza', 0] : ['quieto', 0];
      case 'baila': return ['gana', Math.floor(this.t / 8) % 2];
      case 'guerrero': return this.t < 45 ? ['lanza', 0] : ['punyo', 1];
      case 'acro': return ['cumbre', 0];
      case 'f1': return ['gana', Math.floor(this.t / 10) % 2];
      case 'moto': return ['gana', Math.floor(this.t / 10) % 2];
      case 'masaje': return ['punyo', this.t % 12 < 6 ? 1 : 3];
      case 'escopeta': return this.t < 14 ? ['lanza', 0] : ['punyo', 1];
      case 'farola': return this.t <= 16 ? ['lanza', 0] : this.t <= 60 ? ['escala', Math.floor(this.t / 6) % 2] : this.t <= 108 ? ['lanza', this.t % 12 < 6 ? 1 : 0] : ['cumbre', 0];
      case 'pollo': return ['quieto', 0];
      case 'borracho': return Math.abs(this.vx) > 0.5 ? ['anda', Math.floor(this.tAnim / 5) % 8] : this.t % 18 < 9 ? ['punyo', 1] : ['quieto', 0];
      case 'laterales': return ['subida', 0];
      default:
        if (this.aterriza > 0) return ['aterriza', 0];
        return ['quieto', Math.floor(this.tAnim / (p.nervioso ? 4 : 7)) % 6];
    }
  }
}

// ---------------------------------------------------------------------
//  Golpes y efectos
// ---------------------------------------------------------------------
function choca(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
function rivalDe(f) { return J.luch[0] === f ? J.luch[1] : J.luch[0]; }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

const ARMADURA = ['farola', 'pollo', 'borracho', 'escopeta'];
function golpear(a, d, dmg, stun, emp, op = {}) {
  if (d.estado === 'ko' || J.fase !== 'pelea' || d.invisible > 0) return false;
  const dir = Math.sign(d.x - op.origen) || a.mira;
  const hx = op.x ?? d.x - dir * 8, hy = op.y ?? d.y - 60 * d.s;
  caeHiedra(Math.min(0.04, 0.006 + dmg * 0.0012));   // cada golpe arranca hiedra en Ribarroja
  const deFrente = Math.sign(op.origen - d.x) === d.mira || op.area;
  // Mila es un poco sorda: a veces ni se entera de los golpes flojos
  if (d.p.sorda && dmg < 7 && d.estado !== 'bloquea' && Math.random() < 0.35) {
    d.vida -= dmg * 0.5;
    J.chispas.push({ x: hx, y: hy, t: 0, tipo: 'bloqueo' }); SONIDO.bloqueo(); J.parada = 3;
    texto(pick(['¿EH?', '¿QUÉ DICES?', '¿CÓMO?']), d.x, d.y - d.alto - 6, '#ffe066');
    if (d.vida > 0) return true;
  } else if (d.estado === 'bloquea' && d.enSuelo && deFrente && !(op.bajo && !d.bloqBajo)) {
    d.vida -= dmg * 0.15; d.vx = dir * emp * 0.7;
    J.chispas.push({ x: hx, y: hy, t: 0, tipo: 'bloqueo' });
    SONIDO.bloqueo(); J.parada = 4;
    a.energia = Math.min(100, a.energia + 2);
  } else {
    d.vida -= dmg;
    a.combo = d.estado === 'golpe' ? a.combo + 1 : 1;
    // súperes largos con armadura (farola, pollo, borracho, escopeta): duele, pero no les para
    if (ARMADURA.includes(d.estado) && d.vida > 0) { d.flash = 6; d.tiembla = 8; }
    else {
      d.cambia('golpe'); d.stun = stun; d.vx = dir * emp; d.flash = 6; d.tiembla = 8;
      if (op.lanza || !d.enSuelo) d.vy = op.lanza ? -5.5 : -3;
    }
    J.chispas.push({ x: hx, y: hy, t: 0, tipo: 'golpe' });
    const fuerte = dmg >= 9;
    // el Localito y el Suay: un golpe fuerte tumba el contenedor o la valla que haya detrás del rival
    if (dmg >= 7 || op.lanza) {
      if (Escenario.campana()) { SONIDO.campana(); texto(pick(['¡DONG!', '¡DING DONG!', '¡DOOONG!']), 292, 62, '#ffe8a0', 2); }
      if (Escenario.brindis()) texto(pick(['¡SALUD!', '¡OLÉ!', '¡BIEN DADO!', '¡OTRA!']), 340, 86, '#ffe070', 2);   // Jo levanta la jarra
      const t = Escenario.tumba(d.x);
      if (t) {
        SONIDO.boom(); J.temblor = Math.max(J.temblor, 14);
        if (t.id === 'localito') {
          texto(pick(['¡CATAPUM!', '¡PATAPLÁN!', '¡QUÉ PESTE!']), t.x, t.y - 50, '#c8c8a0', 3);
          chispasSueltas(t.x, SUELO - 20, ['#3a3a44', '#5a7a3a', '#c8b890', '#2a2a2a', '#e8e0c0'], 90, 6, 2);   // basura volando
          for (let i = 0; i < 6; i++) J.proj.push({ tipo: 'garbanzo', visual: true, duenyo: d, x: t.x + (Math.random() - 0.5) * 60, y: SUELO - 40, vx: (Math.random() - 0.5) * 6, vy: -3 - Math.random() * 4, g: 0.3, r: 4, vida: 200 });   // bolsas de basura
        } else {
          texto(pick(['¡CLANC!', '¡CLONG!', '¡CATACLONC!']), t.x, t.y - 30, '#ffd23f', 3);
          chispasSueltas(t.x, t.y, ['#ffd23f', '#e0a020', '#ffffff'], 50, 5, 2);
        }
        polvo(t.x - 20, SUELO); polvo(t.x + 20, SUELO);
      }
    }
    // la tienda de Dani: un golpe fuerte estampa al rival contra el escaparate
    if ((dmg >= 7 || op.lanza) && Escenario.golpeEscaparate(d.x)) {
      const roto = Escenario.persiana >= 0.9 && J.cristalRoto !== true;
      chispasSueltas(d.x, SUELO - 80, ['#ffffff', '#d8f0fc', '#a8d8f0', '#e8fbff'], 60, 5, 2);
      texto(pick(['¡CRAC!', '¡CRIC!', '¡CRAAC!']), d.x, SUELO - 110, '#d8f0fc', 3); J.temblor = Math.max(J.temblor, 10);
      if (roto && ++J.cristales >= 3) { J.cristalRoto = true; texto('¡CRASH!', d.x, SUELO - 130, '#ffffff', 5); destello('#d8f0fc', 10); chispasSueltas(d.x, SUELO - 70, ['#ffffff', '#d8f0fc', '#a8d8f0'], 160, 7, 2); SONIDO.boom(); }
    }
    fuerte ? SONIDO.fuerte() : SONIDO.golpe();
    J.parada = fuerte ? 9 : 6;
    J.temblor = Math.max(J.temblor, fuerte ? 6 : 2);
    a.energia = Math.min(100, a.energia + (op.energia ?? 7));
    d.energia = Math.min(100, d.energia + 4);
    if (Math.random() < 0.45) texto(pick(a.p.popups), hx, hy - 18, '#ffffff');
    if (a.combo >= 3) texto(`${a.combo} GOLPES`, a.lado === 0 ? J.cam + 60 : J.cam + ANCHO - 60, 70, '#ff9f1c', 2);
  }
  if (d.vida <= 0) {
    d.vida = 0;
    d.cambia('ko'); d.vy = -5; d.vx = dir * 2.5;
    J.fase = 'ko'; J.faseT = 0; J.ganador = a.lado; J.parada = 0;
    anuncio('K.O.', DEGRADADO.fuego);
    SONIDO.ko(); J.temblor = 12;
  }
  return true;
}

function polvo(x, y) { J.polvo.push({ x: x - 6, y, t: 0, d: -1 }, { x: x + 6, y, t: 0, d: 1 }); }
function chispasSueltas(x, y, cols, n, fuerza = 3, gordas = 1) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 0.5 + Math.random() * fuerza;
    J.part.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, vida: 20 + Math.random() * 20, col: pick(cols), tam: (Math.random() < 0.3 ? 2 : 1) * gordas });
  }
}
function explosion(x, y, enorme = false) {
  chispasSueltas(x, y, ['#ffffff', '#ffe066', '#ff9f1c', '#e83a2c', '#555555'], enorme ? 160 : 60, enorme ? 8 : 5, enorme ? 2 : 1);
  J.chispas.push({ x, y: y - 6, t: 0, tipo: 'golpe', grande: true });
  if (enorme) {
    J.chispas.push({ x: x - 30, y: y - 30, t: -3, tipo: 'golpe', grande: true }, { x: x + 30, y: y - 20, t: -6, tipo: 'golpe', grande: true });
    onda(x, y - 20, 170, '#ffffff', 5, 7); onda(x, y - 20, 130, '#ff9f1c', 4, 5); onda(x, y - 20, 90, '#e83a2c', 3, 3.5);
    bolaFuego(x, y - 30, 62); bolaFuego(x - 34, y - 14, 36, 3); bolaFuego(x + 36, y - 20, 40, 5);
    destello('#ffffff', 14);
  }
}
// Onda expansiva: anillo pixelado que crece y se desvanece
function onda(x, y, max, col, grosor = 3, vel = 4) { J.ondas.push({ x, y, max, col, grosor, vel, r: 4 }); }
// Bola de fuego que crece, se pone amarilla, naranja y se convierte en humo
function bolaFuego(x, y, max, retraso = 0, cols = ['#ffffff', '#fff3a0', '#ffb703', '#fb8500', '#d62828', '#6a6a6a']) { J.bolas.push({ x, y, max, t: -retraso, cols }); }
// Destello de toda la pantalla
function destello(col = '#ffffff', t = 10) { J.flash = { col, t, max: t }; }
function texto(txt, x, y, col = '#ffffff', esc = 1) { J.textos.push({ txt, x, y, col, esc, vida: 50 }); }
function anuncio(txt, col = DEGRADADO.oro) { J.anuncio = { txt, col, t: 0 }; }

// ---------------------------------------------------------------------
//  Proyectiles y clones
// ---------------------------------------------------------------------
function actualizaProyectiles() {
  for (const p of J.proj) {
    const rival = rivalDe(p.duenyo);
    (p.estela = p.estela || []).push({ x: p.x, y: p.y });
    if (p.estela.length > 6) p.estela.shift();
    p.vy += p.g; p.x += p.vx; p.y += p.vy;
    p.giro = (p.giro || 0) + 1;
    if (p.visual) {  // adornos (tocino que salta): ni golpean ni chocan
      if (p.y > SUELO) { p.y = SUELO; p.vy *= -0.4; p.vx *= 0.7; }
      if (--p.vida <= 0) p.muerto = true;
      continue;
    }
    if (['ja', 'nota', 'notac', 'estrella'].includes(p.tipo)) p.vy = Math.cos(p.giro * 0.25 + (p.fase || 0)) * (p.tipo === 'ja' ? 0.8 : 2.2);
    if (p.tipo === 'onda') p.r = (p.r0 || 30) + p.giro * 0.8;
    if (p.retraso > 0) { p.retraso--; p.x -= p.vx; p.y -= p.vy; p.vy -= p.g; p.giro--; continue; }   // aún no ha salido
    if (p.tipo === 'olla' && p.y < SUELO - 120) p.x += (rival.x - p.x) * 0.04;
    if (p.tipo === 'porro' && p.giro % 2 === 0) J.part.push({ x: p.x - Math.sign(p.vx) * 14, y: p.y - 2, vx: -p.vx * 0.1, vy: -0.6 - Math.random() * 0.4, vida: 30, col: pick(['#d8d8d0', '#b8c8b0', '#a8b8a0']), tam: 2 });   // la olla persigue al rival mientras cae
    if (p.tipo === 'fanta' && p.y > SUELO - 4) {
      p.muerto = true; chispasSueltas(p.x, SUELO - 4, ['#ff9f1c', '#ffb84a', '#ffffff', '#ff7a00'], 50, 4, 2);
      onda(p.x, SUELO - 6, 50, '#ff9f1c', 3, 3);
      texto('¡FSSS!', p.x, SUELO - 34, '#ff9f1c', 2); continue;
    }
    if (p.vuelta !== undefined) {
      // bumerán: frena, vuelve y desaparece al llegar a su dueña
      p.vx += p.vuelta;
      if (Math.sign(p.vx) !== Math.sign(p.vuelta) * -1 && Math.abs(p.x - p.duenyo.x) < 14) { p.muerto = true; continue; }
      if (p.yaGolpeo && Math.sign(p.vx) === Math.sign(p.vuelta)) { p.yaGolpeo = false; }
    }
    if (p.tipo === 'olla' && (p.y >= SUELO - p.r || (p.y + p.r * 0.6 > rival.y - rival.alto && Math.abs(rival.x - p.x) < 40))) {
      p.muerto = true; SONIDO.boom(); J.temblor = 22;
      chispasSueltas(p.x, SUELO - 6, ['#f2d8a0', '#e8c070', '#ffffff', '#c86a3a', '#8a5a2a'], 120, 7, 2);
      for (let i = 0; i < 36; i++) {
        const a = -Math.PI * (0.05 + 0.9 * Math.random()), v = 3 + Math.random() * 6;
        J.proj.push({ tipo: 'tocino', duenyo: p.duenyo, visual: true, x: p.x, y: SUELO - 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.25, r: 3, vida: 70 + Math.random() * 40, esc: 2 });
      }
      onda(p.x, SUELO - 20, 160, '#fff6c0', 5, 6); onda(p.x, SUELO - 20, 110, '#e8c070', 4, 4);
      bolaFuego(p.x, SUELO - 30, 50, 0, ['#ffffff', '#fff6dc', '#f2d8a0', '#e8c070', '#d8d0c0', '#e8e8f0']);
      destello('#fff6c0', 12);
      texto('¡CHOF!', p.x, p.y - 70, '#f2d8a0', 5);
      if (Math.abs(rival.x - p.x) < 100) golpear(p.duenyo, rival, p.dmg, 36, 5, { origen: p.x, lanza: true, area: true, energia: 0, x: rival.x, y: rival.y - 40 });
      continue;
    }
    if (p.tipo === 'olla') continue;   // la olla solo revienta al caer (arriba)
    // Pascu: la paellera gigante cae sobre el rival y revienta en arroz y marisco
    if (p.tipo === 'paella' && (p.y >= SUELO - 30 || (p.vy > 0 && p.y > rival.y - rival.alto && Math.abs(rival.x - p.x) < 50))) {
      p.muerto = true; SONIDO.boom(); J.temblor = 26;
      chispasSueltas(p.x, p.y, ['#f0b83a', '#e8a830', '#fff0a0', '#c8861c', '#ff4a30'], 180, 8, 2);
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI * (0.1 + 0.8 * Math.random()), v = 3 + Math.random() * 5;
        J.proj.push({ tipo: 'marisco', duenyo: p.duenyo, visual: true, color: i % 2, x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.25, r: 6, vida: 80 });
      }
      onda(p.x, p.y, 200, '#fff0a0', 6, 7); onda(p.x, p.y, 140, '#f0b83a', 4, 5);
      bolaFuego(p.x, p.y, 56, 0, ['#ffffff', '#fff6c0', '#ffd23f', '#f0b83a', '#e8e0c8', '#f4f4fa']);
      destello('#fff0a0', 14);
      texto('¡PAELLAZO!', p.x, p.y - 80, '#ffd23f', 5);
      if (Math.abs(rival.x - p.x) < 110) { golpear(p.duenyo, rival, p.dmg, 50, 5, { origen: p.x, lanza: true, area: true, energia: 0, x: rival.x, y: rival.y - 40 }); rival.mareo = 60; }
      continue;
    }
    if (p.tipo === 'paella') continue;
    // Mar: el gondolero cae girando encima del rival y salpica agua de los canales de Venecia
    if (p.tipo === 'gondolero' && (p.y >= SUELO - 30 || (p.vy > 0 && p.y > rival.y - rival.alto && Math.abs(rival.x - p.x) < 45))) {
      p.muerto = true; SONIDO.boom(); J.temblor = 26;
      chispasSueltas(p.x, p.y, ['#3a8ad0', '#6ab8f0', '#ffffff', '#a8e0ff', '#1a5a9a'], 180, 8, 2);
      onda(p.x, p.y, 200, '#6ab8f0', 6, 7); onda(p.x, p.y, 130, '#ffffff', 4, 5);
      bolaFuego(p.x, p.y, 54, 0, ['#ffffff', '#e8f8ff', '#a8e0ff', '#6ab8f0', '#c8e8f8', '#f0f8ff']);
      destello('#a8e0ff', 12);
      texto('¡GONDOLAZO!', p.x, p.y - 80, '#6ab8f0', 5);
      if (Math.abs(rival.x - p.x) < 110) { golpear(p.duenyo, rival, p.dmg, 50, 6, { origen: p.x, lanza: true, area: true, energia: 0, x: rival.x, y: rival.y - 40 }); rival.mareo = 60; }
      continue;
    }
    if (p.tipo === 'gondolero') continue;
    // Valero: la piara de cerdos corre por el suelo dando saltitos
    if (p.tipo === 'cerdito' && p.y > SUELO - 15 && p.vy > 0) { p.y = SUELO - 15; p.vy = -2.5 - Math.random() * 1.5; if (Math.random() < 0.03) texto('¡OINK!', p.x, p.y - 24, '#ffa8b4', 2); }
    // Rubi: los marcianitos bajan en formación moviéndose de lado a lado y luego se lanzan en picado uno a uno
    if (p.tipo === 'marciano' && !p.picado) {
      p.t = (p.t || 0) + 1;
      p.x = p.cx + p.col * 26 + Math.sin(p.t * 0.07) * 30;
      p.y = Math.min(p.by, p.by - 150 + p.t * 2.2);
      if (p.t % 40 === p.fila * 13) J.part.push({ x: p.x, y: p.y + 10, vx: 0, vy: 4, vida: 14, col: '#ffffff', tam: 2 });   // disparitos
      if (p.t > 80 + p.orden * 7) {
        const dx = rival.x - p.x, dy = rival.y - 45 - p.y, d = Math.hypot(dx, dy) || 1;
        p.picado = true; p.vx = dx / d * 6.5; p.vy = dy / d * 6.5; p.g = 0.05;
        if (p.orden % 4 === 0) texto('¡PIU!', p.x, p.y - 14, '#3aff3a', 2);
      }
      continue;
    }
    // objetos gigantes que caen del cielo sobre el rival (ascensor, bola de demolición, genkidama, pesa...)
    if (p.tipo === 'cae') {
      if (p.y < SUELO - 140) p.x += (rival.x - p.x) * 0.05;
      if (p.y >= SUELO - p.r * 0.6 || (p.vy > 0 && p.y + p.r * 0.5 > rival.y - rival.alto && Math.abs(rival.x - p.x) < p.r + 10)) {
        p.muerto = true; SONIDO.boom(); J.temblor = 26;
        chispasSueltas(p.x, p.y, p.cols, 170, 8, 2);
        onda(p.x, p.y, 200, p.cols[0], 6, 7); onda(p.x, p.y, 130, '#ffffff', 4, 5);
        bolaFuego(p.x, p.y, 54, 0, ['#ffffff', p.cols[2] || '#fff6c0', p.cols[1], p.cols[0], '#c8c8c8', '#e8e8e8']);
        destello(p.cols[2] || '#ffffff', 12);
        texto(p.txt, p.x, p.y - 80, p.cols[1], 5);
        if (Math.abs(rival.x - p.x) < 110) { golpear(p.duenyo, rival, p.dmg, 50, 6, { origen: p.x, lanza: true, area: true, energia: 0, x: rival.x, y: rival.y - 40 }); rival.mareo = 60; }
      }
      continue;
    }
    // balón que rebota en el suelo (el de Rubi, que chuta fatal)
    if (p.tipo === 'balon' && p.bota && p.y > SUELO - 12 && p.vy > 0) { p.vy *= -0.75; p.y = SUELO - 12; if (Math.abs(p.vy) < 1) p.muerto = true; }
    if (p.vida !== undefined && --p.vida <= 0) { p.muerto = true; continue; }
    if (p.tipo === 'tnt') {
      if (p.mecha < 0 && p.y >= SUELO - p.r) {
        p.y = SUELO - p.r; p.vx = 0; p.vy = 0; p.g = 0; p.mecha = 75;
        texto('¡SSSSS!', p.x, p.y - 24, '#ff6b6b');
      }
      if (p.mecha > 0 && --p.mecha === 0) {
        p.muerto = true; explosion(p.x, p.y, true); SONIDO.boom(); J.temblor = 26;
        texto('¡BOOM!', p.x, p.y - 80, '#ff9f1c', 6);
        if (Math.abs(rival.x - p.x) < 120 && rival.y > SUELO - 140)
          golpear(p.duenyo, rival, p.dmg, 40, 5, { origen: p.x, lanza: true, area: true, energia: 0, x: rival.x, y: rival.y - 40 });
      }
      continue;
    }
    const caja = { x: p.x - p.r, y: p.y - p.r, w: p.r * 2, h: p.r * 2 };
    // agachado se esquiva lo que va recto por el aire; lo que cae desde arriba (latas, ollas, marisco...) sigue dando
    const esquiva = rival.agachado && rival.enSuelo && p.vy < 2.5 && p.y < SUELO - 30;
    if (!esquiva && choca(caja, rival.cajaCuerpo()) && !p.yaGolpeo) {
      if (p.vuelta !== undefined && --p.golpes > 0) p.yaGolpeo = true;
      else p.muerto = true;
      golpear(p.duenyo, rival, p.dmg, p.stun || 15, p.emp || 2, { origen: p.x - p.vx * 5, energia: 5, x: p.x, y: p.y });
      if (p.marea) { rival.mareo = p.marea; texto('¡HIC!', rival.x, rival.y - rival.alto - 10, '#fff6c0', 2); chispasSueltas(p.x, p.y, ['#d8eef8', '#ffffff', '#f6f2d8'], 24, 3, 2); }
      if (p.tipo === 'fanta') { chispasSueltas(p.x, p.y, ['#ff9f1c', '#ffb84a', '#ffffff', '#ff7a00'], 60, 4, 2); onda(p.x, p.y, 50, '#ff9f1c', 3, 3); texto('¡FSSS!', p.x, p.y - 24, '#ff9f1c', 2); }
      if (p.gorda) { J.temblor = 20; destello('#ff6f91', 10); onda(p.x, p.y, 140, '#ff6f91', 5, 6); chispasSueltas(p.x, p.y, ['#ff7a6a', '#ff9a88', '#ffffff'], 80, 6, 2); texto('¡GAMBAZO!', p.x, p.y - 60, '#ff6f91', 4); }
      if (p.tipo === 'nota') { chispasSueltas(p.x, p.y, ['#ff6b2c', '#ffd166', '#ffffff'], 20, 3, 2); }
      if (p.tipo === 'patin') { chispasSueltas(p.x, p.y, ['#ff4a9a', '#ffffff', '#c4c4d0'], 24, 3, 2); texto('¡CATACROC!', p.x, p.y - 22, '#ffa0d0', 2); }
      if (p.tipo === 'notac' || p.tipo === 'estrella') chispasSueltas(p.x, p.y, ['#ffffff', '#ffd23f', '#4a8aff', '#ff5aa8'], 18, 3, 2);
      if (p.tipo === 'pico') { chispasSueltas(p.x, p.y, ['#3a7ae0', '#8ab8ff', '#ffffff', '#a86a34'], 30, 4, 2); onda(p.x, p.y, 44, '#8ab8ff', 3, 3); texto('¡CLONK!', p.x, p.y - 24, '#8ab8ff', 2); }
      if (p.tipo === 'arcoiris') { chispasSueltas(p.x, p.y, ['#ff3a3a', '#ffe03a', '#3ad060', '#3a9aff', '#8a4aff', '#ffffff'], 40, 4, 2); texto('¡ARCOÍRIS!', p.x, p.y - 24, '#ffe03a', 2); }
      if (p.tipo === 'rotulador') { const cs = [['#d02a3a', '#ff6a7a'], ['#2a6ad0', '#6aa0ff'], ['#2aa04a', '#6ad080'], ['#e0a020', '#ffd060']][p.color % 4]; chispasSueltas(p.x, p.y, [...cs, '#ffffff'], 20, 3, 2); texto('¡ÑAC!', p.x, p.y - 20, cs[1], 2); }
      if (p.tipo === 'fuego') { bolaFuego(p.x, p.y, 22, 0); chispasSueltas(p.x, p.y, ['#ff4a00', '#ff9a00', '#ffe050'], 30, 4, 2); }
      if (['lata', 'trasto', 'pez', 'cartelLim', 'numeroTel', 'piedra', 'blabla', 'comida', 'seVende', 'balon', 'llave', 'sushi', 'monitor', 'pintura', 'esfera', 'cerdito', 'tocino', 'marciano', 'insta', 'gafasNat', 'bici', 'zapatilla'].includes(p.tipo)) {
        const cs = { lata: ['#ffe070', '#ffffff', '#1a6a2a'], trasto: ['#ffffff', '#ffe070', '#c8c8d0'], pez: ['#7ab0c8', '#ffffff', '#3a8ad0'], cartelLim: ['#ffe83a', '#ffffff', '#1a1a10'], numeroTel: ['#ff7ab0', '#ffffff', '#ff3a6a'], piedra: ['#b8b2a4', '#ffffff', '#5a564e'], blabla: ['#ffffff', '#c8c8d0', '#1a1a22'], comida: ['#ffb030', '#ffffff', '#e04a3a'], seVende: ['#e02020', '#ffffff', '#ffd23f'], cerdito: ['#ffa8b4', '#ffffff', '#e07a8a'], tocino: ['#ff9090', '#ffffff', '#a85a2a'], marciano: ['#3aff3a', '#ffffff', '#ff4aff'], insta: ['#ff3a6a', '#ffc83a', '#8a2ad0'], gafasNat: ['#5ab0ff', '#ffffff', '#1a6ad0'], bici: ['#e02020', '#1a1a22', '#ffffff'], zapatilla: ['#3ad8d0', '#ff7a1a', '#ffffff'], balon: ['#ffffff', '#1a1a22', '#c4c4d0'], llave: ['#d4d4e2', '#9c9cac', '#ffffff'], sushi: ['#ffffff', '#ff6a3a', '#2e5a2e'], monitor: ['#1a3ac8', '#ffffff', '#36363e'], pintura: ['#ff6a9a', '#6ac0ff', '#ffe060'], esfera: ['#6ac8ff', '#ffffff', '#2a7aff'] }[p.tipo];
        chispasSueltas(p.x, p.y, cs, p.k > 1 ? 120 : 36, p.k > 1 ? 7 : 4, 2); onda(p.x, p.y, p.k > 1 ? 120 : 44, cs[0], 3, 4);
        if (p.txt) texto(p.txt, p.x, p.y - 26, cs[0], p.k > 1 ? 4 : 2);
        if (p.k > 1) { J.temblor = 20; destello(cs[0], 10); }
      }
      if (p.tipo === 'casco') { chispasSueltas(p.x, p.y, ['#2e2e38', '#ff8a1a', '#ffffff', '#5a7ab0'], 40, 4, 2); onda(p.x, p.y, 50, '#ff8a1a', 3, 3); texto('¡CLONC!', p.x, p.y - 24, '#ffb05a', 2); }
      if (p.tipo === 'perdigon') chispasSueltas(p.x, p.y, ['#ffffff', '#ffe03a', '#5a5a66'], 8, 3, 2);
      if (p.tipo === 'dardo') { chispasSueltas(p.x, p.y, ['#f03a44', '#ffffff', '#c8a060'], 16, 3, 2); }
      if (p.tipo === 'verdura') { const cs = [['#e83a2a', '#ff6a50', '#4aa030'], ['#f07a10', '#ffa040', '#3a8a22'], ['#5a2878', '#8a4aa8', '#4aa030'], ['#4aa030', '#7ccc4a', '#b8f080']][p.color]; chispasSueltas(p.x, p.y, cs, 36, 4, 2); onda(p.x, p.y, 44, cs[1], 3, 3); }
      if (p.tipo === 'porro') { rival.mareo = Math.max(rival.mareo, 90); texto('¡COF, COF!', rival.x, rival.y - rival.alto - 12, '#d8e8c8', 2); bolaFuego(p.x, p.y, 26, 0, ['#ffffff', '#e8e8e0', '#c8d0c0', '#a8b8a0', '#8a9a88', '#7a8a78']); }
      if (p.tipo === 'coca') {
        rival.chocolate = 160; rival.mareo = 90; J.temblor = 22; destello('#7a401e', 12);
        chispasSueltas(p.x, p.y, ['#361808', '#562a10', '#7a401e', '#ffffff', '#f4d088'], 160, 8, 2);
        onda(p.x, p.y, 180, '#a86232', 6, 7); onda(p.x, p.y, 120, '#f4d088', 4, 5);
        texto('¡COCAZO!', p.x, p.y - 70, '#f4d088', 5);
      }
      if (p.tipo === 'ajedrez') { chispasSueltas(p.x, p.y, p.negra ? ['#2e2e38', '#7a7a8c', '#ffffff'] : ['#ece4d0', '#ffffff', '#a89a80'], 30, 4, 2); onda(p.x, p.y, 44, '#ffffff', 3, 3); texto(p.pieza === 'rey' ? '¡JAQUE MATE!' : '¡JAQUE!', p.x, p.y - 24, '#ffffff', 2); }
      if (p.tipo === 'bloque') { chispasSueltas(p.x, p.y, ['#8b5a2b', '#a0a0a0', '#5aa832', '#ffffff'], 30, 4, 2); onda(p.x, p.y, 44, '#ffffff', 3, 3); }
    }
    if (p.y > SUELO + 4 || p.x < -30 || p.x > MUNDO + 30) {
      if (p.y > SUELO + 4) chispasSueltas(p.x, SUELO, ['#8c6a40', '#b48c5a'], 8, 2, 2);
      if (p.gorda && p.y > SUELO + 4) { J.temblor = 20; onda(p.x, SUELO - 10, 140, '#ff6f91', 5, 6); destello('#ff6f91', 8); texto('¡CATAPLÁN!', p.x, SUELO - 70, '#ff6f91', 3); }
      p.muerto = true;
    }
  }
  // dos proyectiles de jugadores distintos se anulan
  for (const a of J.proj) for (const b of J.proj) {
    if (a !== b && !a.muerto && !b.muerto && a.duenyo !== b.duenyo && a.tipo !== 'tnt' && b.tipo !== 'tnt'
        && Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r) {
      a.muerto = b.muerto = true;
      J.chispas.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, t: 0, tipo: 'bloqueo' }); SONIDO.bloqueo();
    }
  }
  J.proj = J.proj.filter(p => !p.muerto);

  for (const c of J.clones) {
    if (c.retraso > 0) { c.retraso--; continue; }
    c.x += c.vx; c.tAnim++;
    if (c.tAnim % 5 === 0) polvo(c.x - c.vx * 3, SUELO);
    const rival = rivalDe(c.duenyo), s = c.p.escala;
    if (!c.golpeo && choca({ x: c.x - 14 * s, y: c.y - 100 * s, w: 28 * s, h: 100 * s }, rival.cajaCuerpo())) {
      c.golpeo = true;
      golpear(c.duenyo, rival, 5, 20, c.ultimo ? 4.5 : 1.5, { origen: c.x - c.vx * 3, lanza: c.ultimo, energia: 0 });
    }
    if (c.x < -60 || c.x > MUNDO + 60) c.muerto = true;
  }
  J.clones = J.clones.filter(c => !c.muerto);
}

function actualizaEfectos() {
  for (const p of J.part) { p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.vx *= 0.97; p.vida--; if (p.y > SUELO + 2) { p.y = SUELO + 2; p.vy *= -0.3; } }
  J.part = J.part.filter(p => p.vida > 0);
  for (const t of J.textos) { t.y -= 0.5; t.vida--; }
  J.textos = J.textos.filter(t => t.vida > 0);
  for (const c of J.chispas) c.t++;
  J.chispas = J.chispas.filter(c => c.t < (c.grande ? 16 : 10));
  for (const p of J.polvo) { p.t++; p.x += p.d * 0.4; }
  for (const c of J.carteles) c.y = Math.min(SUELO, c.y + 6);
  J.polvo = J.polvo.filter(p => p.t < 16);
  if (J.anuncio && ++J.anuncio.t > 75) J.anuncio = null;
  if (J.temblor > 0) J.temblor--;
  for (const o of J.ondas) o.r += o.vel;
  for (const b of J.bolas) { b.t++; if (b.t > 8) b.y -= 0.6; }
  J.bolas = J.bolas.filter(b => b.t < 34);
  J.ondas = J.ondas.filter(o => o.r < o.max);
  if (J.flash && --J.flash.t <= 0) J.flash = null;
  if (J.disco) {   // Teresa: discoteca, el rival baila a la fuerza y cada compás le da
    const d = J.disco, r = rivalDe(d.f);
    d.t++;
    if (d.t > 30 && d.t % 24 === 0 && d.t < 170) {
      golpear(d.f, r, 4.5, 30, 0.5, { origen: r.x, area: true, energia: 0, x: r.x, y: r.y - r.alto + 20 });
      r.baila = 30; texto(pick(d.regueton ? ['¡PERREO!', '¡DALE!', '¡PA\' ABAJO!', '¡DURO!'] : ['¡A BAILAR!', '¡UNO, DOS!', '¡ESE RITMO!', '¡OLÉ!']), r.x, r.y - r.alto - 14, pick(['#ff5aa8', '#4ad0ff', '#ffd23f']), 2);
      onda(r.x, r.y - 40, 80, pick(['#ff5aa8', '#4ad0ff', '#ffd23f']), 3, 4);
    }
    if (d.t > 190) J.disco = null;
  }

}

// ---------------------------------------------------------------------
//  Ordenador (flojito, para que sea divertido)
// ---------------------------------------------------------------------
class CPU {
  constructor() { this.espera = 30; this.mov = null; this.tMov = 0; this.bloq = 0; }
  piensa(f, r) {
    const o = { ...NADA };
    if (J.prueba === 'especial' && f.lado === 0 && f.cdEsp === 0 && f.enSuelo) { o.espP = true; return o; } // solo para pruebas
    if (J.prueba === 'esquiva') { if (f.lado === 1) { o.aba = true; return o; } if (f.cdEsp === 0 && f.enSuelo) o.espP = true; return o; }   // solo para pruebas
    if (J.prueba === 'agacha' && f.lado === 0) { o.aba = true; if (f.estado === 'agacha' && f.t > 20) o[Math.random() < 0.5 ? 'patP' : 'punP'] = true; return o; }   // solo para pruebas
    if (J.prueba === 'doble' && f.lado === 0) { if (f.enSuelo) o.arr = true; else if (f.t === 12) o.arrP = true; return o; }   // solo para pruebas
    if (J.prueba === 'super' && f.lado === 0 && f.energia >= 100 && f.enSuelo) { o.supP = true; return o; } // solo para pruebas
    if (this.bloq > 0) { this.bloq--; o.aba = true; o[f.mira > 0 ? 'izq' : 'der'] = true; return o; }
    if (f.estado === 'escala') { o.arr = Math.random() < 0.5; if (Math.random() < 0.04) o.patP = true; return o; }
    if (this.mov && this.tMov > 0) { this.tMov--; o[this.mov] = true; }
    if (--this.espera > 0) return o;
    this.espera = 7 + Math.floor(Math.random() * 12);
    const d = r.x - f.x, ad = Math.abs(d);
    const hacia = d > 0 ? 'der' : 'izq', huye = d > 0 ? 'izq' : 'der';
    const amenaza = (r.estado === 'ataque' && ad < 65) ||
      J.proj.some(p => p.duenyo === r && p.tipo !== 'tnt' && Math.abs(p.x - f.x) < 80 && Math.sign(p.vx) === Math.sign(f.x - p.x));
    const alcance = 44 * f.s + 6, x = Math.random();
    if (amenaza && x < 0.4) { this.bloq = 18; this.mov = null; return o; }
    if (f.energia >= 100 && x < 0.25) { o.supP = true; return o; }
    if (ad > 120) {
      if (f.cdEsp === 0 && x < 0.3) o.espP = true;
      else if (x < 0.4) { o.arr = true; o[hacia] = true; this.mov = hacia; this.tMov = 10; }
      else { this.mov = hacia; this.tMov = 20; }
    } else if (ad < alcance) {
      if (x < 0.4) { o.punP = true; o.aba = Math.random() < 0.3; }
      else if (x < 0.7) { o.patP = true; o.aba = Math.random() < 0.3; }
      else if (x < 0.82) { this.mov = huye; this.tMov = 14; }
      else if (x < 0.88) o.arr = true;
    } else {
      if (x < 0.12 && f.cdEsp === 0) o.espP = true;
      else if (x < 0.2) { o.arr = true; this.mov = hacia; this.tMov = 12; }
      else { this.mov = hacia; this.tMov = 12; }
    }
    return o;
  }
}

// ---------------------------------------------------------------------
//  Flujo de la partida
// ---------------------------------------------------------------------
function empiezaPartida() {
  const p0 = PERSONAJES[J.sel[0].i], p1 = PERSONAJES[J.sel[1].i];
  J.luch = [new Luchador(p0, 0, J.demo === 'pelea' || J.auto), new Luchador(p1, 1, J.modo === 1)];
  J.victorias = [0, 0]; J.ronda = 1; J.cristales = 0; J.cristalRoto = false; J.persianaAviso = false;
  Escenario.avance = 0;   // Ribarroja empieza con la hiedra entera
  empiezaRonda();
}
function empiezaRonda() {
  J.luch.forEach(l => l.reset());
  if (J.tipo === 'batalla') J.luch.forEach(l => { l.vida = l.vidaRoja = Batalla.vidaInicial(l.p.id); });   // los ganadores arrastran su vida
  J.proj = []; J.clones = []; J.part = []; J.textos = []; J.chispas = []; J.polvo = []; J.carteles = []; J.ondas = []; J.flash = null; J.bolas = []; J.disco = null; J.cajas = []; J.cajaT = 240;
  J.tiempo = 60; J.fase = 'intro'; J.faseT = 0; J.ganador = -1; J.superFlash = null; J.parada = 0;
  J.cam = (MUNDO - ANCHO) / 2;
  anuncio(J.tipo === 'batalla' ? `COMBATE ${J.bat.combate}` : `RONDA ${J.ronda}`);
  SONIDO.voz();
}
function vaA(fase) { J.fase = fase; J.faseT = 0; }

function paso() {
  Mandos.actualiza(teclas, pulsadas);   // mandos y botones de la pantalla pulsan las mismas teclas
  J.frames++;
  Escenario.construye(); Escenario.paso(J.frames);
  if (pulsadas.has('KeyM')) Musica.alterna();
  if ((pulsadas.has('Escape') || pulsadas.has('KeyP')) && J.fase === 'pelea') J.pausa = !J.pausa;
  if (J.pausa) { pulsadas.clear(); return; }
  J.faseT++;

  // música según la pantalla
  if (['titulo', 'select', 'escenario', 'equipo', 'batalla'].includes(J.fase)) Musica.toca('titulo');
  else if (['vs', 'intro', 'pelea'].includes(J.fase)) Musica.toca('pelea');

  switch (J.fase) {
    case 'titulo':
      if (['KeyW', 'ArrowUp'].some(c => pulsadas.has(c))) { J.menuSel = (J.menuSel + OPCIONES() - 1) % OPCIONES(); SONIDO.menu(); }
      if (['KeyS', 'ArrowDown'].some(c => pulsadas.has(c))) { J.menuSel = (J.menuSel + 1) % OPCIONES(); SONIDO.menu(); }
      if (confirmar()) {
        J.sel = [{ i: 0, ok: false }, { i: Math.min(1, PERSONAJES.length - 1), ok: false }];
        SONIDO.ok();
        if (J.menuSel < 2) { J.tipo = 'libre'; J.modo = J.menuSel + 1; vaA('select'); J.selPaso = 0; }   // lucha libre
        else Batalla.inicia(J.menuSel - 1);                                                            // batalla
      }
      break;
    case 'select': pasoSeleccion(); break;
    case 'escenario': pasoEscenario(); break;
    case 'equipo': pasoEquipo(); break;
    case 'batalla': pasoBatalla(); break;
    case 'finBatalla': pasoFinBatalla(); break;
    case 'vs': if (J.faseT > 130 || (J.faseT > 30 && confirmar())) empiezaPartida(); break;
    case 'intro':
      J.luch.forEach(l => l.actualiza(NADA, rivalDe(l)));
      if (J.faseT === 70) { anuncio('¡A LUCHAR!', DEGRADADO.fuego); SONIDO.voz(); }
      if (J.faseT >= 95) vaA('pelea');
      break;
    case 'pelea':
      if (J.superFlash) {
        if (--J.superFlash.t <= 0) { PODERES[J.superFlash.f.p.id].super(J.superFlash.f); J.superFlash = null; }
        break;
      }
      if (J.parada > 0) { J.parada--; J.luch.forEach(l => { if (l.tiembla > 0) l.tiembla--; }); break; }
      pasoPelea();
      if (J.fase === 'pelea' && J.faseT % 60 === 0 && --J.tiempo <= 0) {
        vaA('ko');
        const [a, b] = J.luch;
        J.ganador = a.vida === b.vida ? -1 : (a.vida > b.vida ? 0 : 1);
        anuncio('¡TIEMPO!');
      }
      break;
    case 'ko':
      if (J.faseT >= 60 || J.faseT % 3 === 0) { // cámara lenta al principio
        J.luch.forEach(l => l.actualiza(NADA, rivalDe(l)));
        actualizaProyectiles();
        mueveCamara();
      }
      if (J.faseT === 80) {
        if (J.ganador >= 0) {
          const g = J.luch[J.ganador];
          J.victorias[J.ganador]++;
          g.cambia('gana'); g.vx = 0;
          anuncio(`¡GANA ${g.p.nombre}!`);
          // Tere tenía una inmobiliaria: al ganar, cartel de VENDIDO junto al rival
          if (g.p.id === 'tere') { const perd = rivalDe(g); J.carteles.push({ x: perd.x + perd.mira * -6, y: -40, txt: 'VENDIDO' }); }
        } else anuncio('¡EMPATE!');
      }
      if (J.faseT === 210 && J.tipo === 'batalla') { Batalla.resultado(J.ganador); break; }   // en la batalla, un solo asalto
      if (J.faseT === 210) {
        if (J.victorias[0] >= 2 || J.victorias[1] >= 2) {
          const antes = PERSONAJES.filter(q => q.secreto && Desbloqueo.abierto(q)); Desbloqueo.suma();
          J.recienDesbloqueado = PERSONAJES.find(q => q.secreto && Desbloqueo.abierto(q) && !antes.includes(q)) || null;
          vaA('final');
          J.frase = pick(J.luch[J.victorias[0] >= 2 ? 0 : 1].p.frases);
          Musica.toca('victoria');
        } else { J.ronda++; empiezaRonda(); }
      }
      break;
    case 'final':
      J.luch.forEach(l => l.actualiza(NADA, rivalDe(l)));
      if (J.faseT > 60 && confirmar()) { vaA('select'); J.selPaso = 0; J.sel.forEach(s => s.ok = false); SONIDO.ok(); }
      break;
  }
  actualizaEfectos();
  pulsadas.clear();
}

// El escenario cambia con el combate: en Ribarroja se cae la hiedra (soltando hojas) y en La Paca las aceitunas
function caeHiedra(cuanto) {
  if (Escenario.avance >= 1) return;
  Escenario.avance = Math.min(1, Escenario.avance + cuanto);   // en La Paca se caen las aceitunas
  if (Escenario.id !== 'ribarroja') return;
  const n = cuanto > 0.01 ? 18 : (Math.random() < 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const h = Escenario.hojaAlAzar(Escenario.avance);
    if (h) J.part.push({ x: h.x, y: h.y, vx: (Math.random() - 0.5) * 1.6, vy: -Math.random() * 1.2, vida: 60 + Math.random() * 40, col: pick(['#2e6a24', '#3e8a2e', '#5aa83a', '#8acc5a', '#24501c']), tam: 2 });
  }
}

// Farmacia de Cortes: de vez en cuando cae una caja de cartón encima de alguno de los dos
function pasoCajas() {
  if (Escenario.id !== 'farmacia') return;
  if (--J.cajaT <= 0) {
    J.cajaT = J.prueba === 'cajas' ? 30 : 260 + Math.floor(Math.random() * 260);   // (prueba=cajas: muy seguidas)
    const v = pick(J.luch);
    J.cajas.push({ x: Math.max(30, Math.min(MUNDO - 30, v.x + (Math.random() - 0.5) * 70)), y: -40, vy: 0, giro: (Math.random() - 0.5) * 0.08, ang: 0, suelo: 0 });
    if (Math.random() < 0.3) J.cajaT = 40;   // a veces caen dos seguidas
  }
  for (const c of J.cajas) {
    if (c.suelo) { if (++c.suelo > 90) c.muerta = true; continue; }
    c.vy += 0.3; c.y += c.vy; c.ang += c.giro;
    for (const l of J.luch) {
      if (l.estado === 'ko' || c.y < l.y - l.alto - 6 || c.y > l.y - 10 || Math.abs(l.x - c.x) > 26) continue;
      // golpe de la caja: nadie se lleva el mérito (si te tumba, gana el otro)
      const nadie = { energia: 0, combo: 0, lado: 1 - l.lado, mira: 1, x: c.x, p: { popups: ['¡PUMBA!', '¡FRÁGIL!', '¡AY!', '¡CATAPUM!'] } };
      golpear(nadie, l, 7, 26, 1.5, { origen: c.x, area: true, energia: 0, x: c.x, y: c.y });
      chispasSueltas(c.x, c.y, ['#c08a50', '#9a6a38', '#ecc48a', '#ffffff'], 40, 4, 2); onda(c.x, c.y, 50, '#ecc48a', 3, 3);
      texto('¡PUMBA!', c.x, c.y - 24, '#ecc48a', 2); J.temblor = 8; SONIDO.boom();
      c.muerta = true; break;
    }
    if (!c.muerta && c.y >= SUELO - 16) { c.y = SUELO - 16; c.suelo = 1; c.ang = 0; polvo(c.x, SUELO); J.temblor = Math.max(J.temblor, 4); chispasSueltas(c.x, SUELO - 4, ['#c08a50', '#d8c8a8'], 10, 2, 2); }
  }
  J.cajas = J.cajas.filter(c => !c.muerta);
}

function pasoPelea() {
  pasoCajas();
  if (J.prueba === 'tumba' && J.faseT === 20) { Escenario.tumba(80); Escenario.tumba(400); if (Escenario.campana()) texto('¡DONG!', 292, 62, '#ffe8a0', 2); }   // solo para pruebas
  if (Escenario.id === 'tienda' && !J.persianaAviso && Escenario.persiana > 0.02) { J.persianaAviso = true; texto('¡RRRRRRR! ¡ABRE LA TIENDA!', 400, 110, '#ffe066', 2); }
  caeHiedra(1 / (75 * 60));
  const [a, b] = J.luch;
  const entradas = J.luch.map((l, i) => {
    if (l.cpu) return l.cpu.piensa(l, rivalDe(l));
    if (J.modo === 1) return mezcla(leeMando(MANDOS[0]), leeMando(MANDOS[1]));
    return leeMando(MANDOS[i]);
  });
  a.actualiza(entradas[0], b);
  b.actualiza(entradas[1], a);
  // que no se atraviesen
  const dx = b.x - a.x, min = 40 * (a.s + b.s) / 2;
  if (Math.abs(dx) < min && Math.abs(a.y - b.y) < 60 && a.estado !== 'ko' && b.estado !== 'ko') {
    const emp = (min - Math.abs(dx)) / 2 * (Math.sign(dx) || 1);
    a.x = Math.max(MINX, Math.min(MAXX, a.x - emp)); b.x = Math.max(MINX, Math.min(MAXX, b.x + emp));
  }
  mueveCamara();
  actualizaProyectiles();
}

// La cámara sigue el punto medio y no deja que se separen más que la pantalla
function mueveCamara() {
  const [a, b] = J.luch;
  const objetivo = Math.max(0, Math.min(MUNDO - ANCHO, (a.x + b.x) / 2 - ANCHO / 2));
  J.cam += (objetivo - J.cam) * 0.2;
  for (const l of J.luch) l.x = Math.max(J.cam + 12, Math.min(J.cam + ANCHO - 12, l.x));
}

function pasoSeleccion() {
  const mueve = (s, m) => {
    if (s.ok) return;
    const n = ORDEN_SEL.length, k = ORDEN_SEL.indexOf(s.i);
    if (m.izqP) { s.i = ORDEN_SEL[(k + n - 1) % n]; SONIDO.menu(); }
    if (m.derP) { s.i = ORDEN_SEL[(k + 1) % n]; SONIDO.menu(); }
    // arriba y abajo cambian de fila: se va a la casilla más cercana de la fila de al lado
    for (const [pulsa, d] of [[m.arrP, -1], [m.abaP, 1]]) {
      if (!pulsa) continue;
      const [c, f] = casilla(s.i), otras = ORDEN_SEL.filter(j => casilla(j)[1] === f + d);
      if (otras.length) { s.i = otras.reduce((a, b) => (Math.abs(casilla(b)[0] - c) < Math.abs(casilla(a)[0] - c) ? b : a)); SONIDO.menu(); }
    }
  };
  const valida = s => disponible(s.i);
  const m0 = leeMando(MANDOS[0]), m1 = leeMando(MANDOS[1]);
  if (J.modo === 2) {
    [m0, m1].forEach((m, k) => {
      const s = J.sel[k];
      mueve(s, m);
      if ((m.punP || (k === 0 && pulsadas.has('Enter'))) && valida(s) && !s.ok) { s.ok = true; SONIDO.ok(); }
      if (m.patP && s.ok) s.ok = false;
    });
    if (pulsadas.has('Escape')) vaA('titulo');
  } else {
    const m = mezcla(m0, m1), s = J.sel[J.selPaso];
    mueve(s, m);
    if ((m.punP || pulsadas.has('Enter') || pulsadas.has('Space')) && valida(s)) {
      s.ok = true; SONIDO.ok();
      if (J.selPaso === 0) { J.selPaso = 1; J.sel[1].ok = false; }
    }
    if (m.patP || pulsadas.has('Backspace') || pulsadas.has('Escape')) {
      if (J.selPaso === 1 && !J.sel[1].ok) { J.selPaso = 0; J.sel[0].ok = false; }
      else if (J.selPaso === 0) vaA('titulo');
    }
  }
  if (J.sel[0].ok && J.sel[1].ok) { vaA('escenario'); SONIDO.ok(); }
}

// Elegir escenario: cualquiera de los dos jugadores puede moverse por la lista
function pasoEscenario() {
  const m = mezcla(leeMando(MANDOS[0]), leeMando(MANDOS[1]));
  const n = ESCENARIOS.length;
  if (m.izqP) { J.escenario = (J.escenario + n - 1) % n; SONIDO.menu(); }
  if (m.derP) { J.escenario = (J.escenario + 1) % n; SONIDO.menu(); }
  if (m.arrP && J.escenario - ESC_COLS >= 0) { J.escenario -= ESC_COLS; SONIDO.menu(); }
  if (m.abaP && J.escenario + ESC_COLS < n) { J.escenario += ESC_COLS; SONIDO.menu(); }
  if (J.faseT > 8 && (m.punP || pulsadas.has('Enter') || pulsadas.has('Space'))) {
    Escenario.elige(J.escenario);
    if (J.tipo === 'batalla') { vaA('batalla'); SONIDO.ok(); } else { vaA('vs'); SONIDO.voz(); }
  } else if (m.patP || pulsadas.has('Backspace') || pulsadas.has('Escape')) {
    if (J.tipo === 'batalla') vaA(J.modo === 1 ? 'equipo' : 'titulo');
    else { vaA('select'); J.sel[1].ok = false; if (J.modo === 1) J.selPaso = 1; }
  }
}

// =====================================================================
//  DIBUJO
// =====================================================================
function dibujaLuchador(g, f, cam, alfa = 1) {
  const [nombre, fr] = f.fotograma ? f.fotograma() : ['anda', Math.floor(f.tAnim / 4) % 6];
  const blanco = f.flash > 0 && f.flash % 4 < 2;
  const spr = sprite(f.p, nombre, fr, blanco);
  let x = Math.round(f.x - cam), y = Math.round(f.y);
  if (f.tiembla > 0 && J.parada > 0) x += (J.frames % 2 ? 1 : -1);
  if (f.p.nervioso && f.estado === 'quieto' && J.frames % 6 < 3) x += 1;
  const ox = nombre === 'tumbado' ? SPR_OX + 20 : SPR_OX;
  // Salva invisible: apenas un brillo en el aire (parpadea cuando está a punto de volver)
  if (f.invisible > 0) alfa *= f.invisible < 45 && f.invisible % 6 < 3 ? 0.5 : 0.08;
  g.save();
  g.globalAlpha = alfa;
  // Edgar disfrazado de pollo gigante, con su cara asomando por el hueco
  if (f.estado === 'pollo' && f.t > 2) {
    const andando = Math.abs(f.vx) > 0.5, pc = HD.pollo(andando ? Math.floor(f.t / 5) % 2 : 0);
    const bote = andando ? Math.abs(Math.sin(f.t * 0.6)) * 3 : 0, picando = f.t % 14 < 4 && f.t > 20 ? 6 : 0;
    g.translate(x, y - bote); if (f.mira < 0) g.scale(-1, 1);
    g.rotate(picando ? 0.12 : 0);
    g.drawImage(pc, -48, -130);
    const cara = caraCanvas(f.p.id, 'juego'), k = 0.68;
    g.drawImage(cara, Math.round(63 - 48 - cara.width * k / 2), Math.round(44 - 130 - cara.height * k / 2), Math.round(cara.width * k), Math.round(cara.height * k));
    g.restore(); return;
  }
  // Timpi borracho: se tambalea de un lado a otro
  if (f.estado === 'borracho') {
    g.translate(x, y); g.rotate(Math.sin(f.t * 0.15) * 0.22); g.translate(-x, -y);
  }
  // voltereta: el sprite encogido gira a cuartos de vuelta (giros exactos, sin perder píxeles)
  if (f.estado === 'salto' && f.voltereta) {
    const aire = 2 * f.p.salto * SALTO_EXTRA / G, ini = 5, fin = aire - 7;
    if (f.t > ini && f.t < fin) {
      const q = Math.min(3, Math.floor((f.t - ini) / ((fin - ini) / 4)));
      const enc = sprite(f.p, 'cumbre', 0, blanco), cy = Math.round(56 * f.s);
      g.translate(x, y - cy);
      g.rotate(q * Math.PI / 2 * f.mira);
      if (f.mira < 0) g.scale(-1, 1);
      g.drawImage(enc, -SPR_OX, cy - SPR_OY);
      g.restore();
      return;
    }
  }
  // volteretas laterales de Marco: el cuerpo da la vuelta entera (de canto, apoyando manos)
  if (f.estado === 'laterales') {
    const a = (f.t % 18) / 18 * Math.PI * 2, cy = Math.round(56 * f.s);
    g.translate(x, y - cy); g.rotate(a * f.mira); if (f.mira < 0) g.scale(-1, 1);
    g.drawImage(spr, -SPR_OX, cy - SPR_OY); g.restore(); return;
  }
  // volteretas de Nico: cuartos de vuelta
  if (f.estado === 'acro') {
    const q = Math.floor((f.t % 22) / 22 * 4), cy = Math.round(56 * f.s);
    g.translate(x, y - cy); g.rotate(q * Math.PI / 2 * f.mira); if (f.mira < 0) g.scale(-1, 1);
    g.drawImage(spr, -SPR_OX, cy - SPR_OY); g.restore(); return;
  }
  // Joan superguerrero: llamas doradas detrás y el cuerpo brillando
  if (f.estado === 'guerrero') {
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2, h = f.alto * (0.75 + 0.25 * Math.sin(J.frames * 0.5 + i)), w = 26 * f.s + Math.sin(J.frames * 0.3 + i * 2) * 6;
      g.fillStyle = i % 2 ? 'rgba(255,214,63,.5)' : 'rgba(255,246,160,.45)';
      g.beginPath(); g.moveTo(x + Math.cos(a) * w, y); g.lineTo(x + Math.cos(a) * w * 0.4, y - h - 12); g.lineTo(x + Math.cos(a + 0.4) * w, y - h * 0.5); g.closePath(); g.fill();
    }
  }
  let mira = f.estado === 'calvo' ? -f.mira : f.mira;
  // bailando: se gira de un lado a otro al ritmo
  if (f.estado === 'baila' || f.baila > 0) mira = Math.floor((f.t + J.frames) / 9) % 2 ? -mira : mira;
  if (f.estado === 'especial' && f.p.id === 'teresa' && f.t < 16) mira = Math.floor(f.t / 3) % 2 ? -mira : mira;   // pirueta
  if (f.estado === 'patines' && f.t >= 14) mira = Math.floor(f.t / 3) % 2 ? -mira : mira;   // Ferran girando
  if (mira < 0) { g.translate(x, 0); g.scale(-1, 1); g.drawImage(spr, -ox, y - SPR_OY); }
  else g.drawImage(spr, x - ox, y - SPR_OY);
  if (f.estado === 'guerrero' && J.frames % 4 < 2) {   // destello dorado sobre el cuerpo
    g.globalAlpha = 0.45; const d = silueta(spr, '#ffe066');
    if (mira < 0) g.drawImage(d, -ox, y - SPR_OY); else g.drawImage(d, x - ox, y - SPR_OY);
  }
  if (f.estado === 'escopeta' && f.t >= 10) {   // Prosikito con la escopeta en las manos
    const e = HD.escopeta(), sx = mira < 0 ? 0 : x, retro = (f.t > 22 && f.t < 28) || (f.t > 52 && f.t < 58) ? -4 : 0;
    g.drawImage(e, sx + Math.round((8 + retro) * f.s), Math.round(y - 80 * f.s));
  }
  if (f.estado === 'borracho') { const b = HD.botellin(); g.drawImage(b, (mira < 0 ? 0 : x) - 22, Math.round(y - 92 * f.s)); }
  g.restore();
}

function dibujaMundo(g) {
  const cam = Math.round(J.cam);
  g.save();
  if (J.temblor > 0) g.translate(Math.round((Math.random() - 0.5) * J.temblor), Math.round((Math.random() - 0.5) * J.temblor * 0.5));
  Escenario.dibuja(g, cam, J.frames, J.superFlash ? 0.55 : 0);
  // sombras
  for (const l of J.luch) dibujaSombra(g, l.x - cam, SUELO + 1, 16 * l.s * Math.max(0.4, 1 - (SUELO - l.y) / 150));
  // polvo
  for (const p of J.polvo) {
    const r = 2 + p.t / 4, x = Math.round(p.x - cam), y = Math.round(p.y - p.t / 5);
    g.fillStyle = p.t < 8 ? '#e8d8b8' : '#c8b088';
    for (let dy = -r; dy <= 0; dy++) for (let dx = -r; dx <= r; dx++)
      if (dx * dx + dy * dy <= r * r && (dx + dy + p.t) % 2 === 0) g.fillRect(x + dx, y + dy, 1, 1);
  }
  for (const c of J.clones) if (c.retraso <= 0) {
    // rayas de velocidad detrás de cada Fernando
    for (let i = 0; i < 6; i++) rect(g, Math.round(c.x - cam - c.mira * (30 + i * 9)), Math.round(c.y - 20 - i * 17), 18 + (i % 3) * 8, 2, i % 2 ? '#ffffff' : '#ffe066');
    dibujaLuchador(g, c, cam, 0.9);
  }
  // el calvo: rayos de sol detrás del culo
  for (const l of J.luch) if (l.estado === 'farola' && l.farolaX != null) {   // la farola del Poti sale del suelo
    const fa = HD.farola(), sube = Math.min(1, l.t / 16), fx = Math.round(l.farolaX - cam - fa.width / 2 + 4);
    g.save(); g.beginPath(); g.rect(fx - 2, 0, fa.width + 4, SUELO + 2); g.clip();
    g.drawImage(fa, fx, Math.round(SUELO + 2 - fa.height * sube)); g.restore();
  }
  for (const l of J.luch) if (l.estado === 'calvo' && l.t > 10) {
    const cx = Math.round(l.x - cam + l.mira * 26 * l.s), cy = Math.round(l.y - 58 * l.s);
    g.save(); g.globalAlpha = 0.55;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2 + J.frames * 0.03;
      g.beginPath(); g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a - 0.1) * 220, cy + Math.sin(a - 0.1) * 220); g.lineTo(cx + Math.cos(a + 0.1) * 220, cy + Math.sin(a + 0.1) * 220);
      g.fillStyle = i % 2 ? '#ffe066' : '#fff6c0'; g.fill();
    }
    g.restore();
  }
  // el que ataca se pinta delante
  const orden = [...J.luch].sort((a, b) => (['ataque', 'super', 'especial'].includes(a.estado)) - (['ataque', 'super', 'especial'].includes(b.estado)));
  orden.forEach(l => {
    if (l.estado === 'moto' && l.coche) {   // la moto de Garri (y los demás vehículos)
      dibujaLuchador(g, l, cam);
      const c = HD[l.veh?.sprite || 'moto'](Math.floor(J.frames / 2) % 4), x = Math.round(l.coche.x - cam);
      g.save(); g.translate(x, SUELO + 2); if (l.mira < 0) g.scale(-1, 1); g.drawImage(c, -Math.floor(c.width / 2), -c.height); g.restore();
      for (let i = 0; i < 5; i++) rect(g, x - l.mira * (70 + i * 14), SUELO - 34 + i * 6, 22, 2, i % 2 ? '#ffffff' : '#ffb05a');
    } else if (l.estado === 'f1' && l.coche) {   // el Fórmula 1 de Alba
      dibujaLuchador(g, l, cam);
      const c = HD.formula1(Math.floor(J.frames / 2) % 4), x = Math.round(l.coche.x - cam);
      g.save(); g.translate(x, SUELO - 22); if (l.mira < 0) g.scale(-1, 1); g.drawImage(c, -66, -24); g.restore();
      for (let i = 0; i < 5; i++) rect(g, x - l.mira * (75 + i * 14), SUELO - 30 + i * 5, 22, 2, i % 2 ? '#ffffff' : '#ff8a7a');
    } else if (l.estado === 'patines') {   // Ferran girando sobre sus patines
      dibujaLuchador(g, l, cam);
      const c = HD.patin(), x = Math.round(l.x - cam), y = Math.round(l.y);
      for (const d of [-1, 1]) { g.save(); g.translate(x + d * 9, y - 12); if (l.mira < 0) g.scale(-1, 1); g.drawImage(c, -20, -12); g.restore(); }
    } else dibujaLuchador(g, l, cam);
  });
  for (const l of J.luch) if (l.mareo > 0 && l.estado !== 'ko') dibujaEstrellitas(g, Math.round(l.x - cam), Math.round(l.y - l.alto - 6), J.frames);
  for (const l of J.luch) if (l.estado === 'calvo' && l.t > 10) {
    // el culo, el doble de grande (con un rebote al aparecer)
    const cx = Math.round(l.x - cam + l.mira * 22 * l.s), cy = Math.round(l.y - 58 * l.s), k = (l.t < 18 ? 0.5 + (l.t - 10) / 16 : 1 + (l.t < 24 ? (24 - l.t) * 0.04 : 0)) * l.s;
    const c = HD.culo();
    g.save(); g.translate(cx, cy); g.scale(l.mira * k, k); g.drawImage(c, -12, -Math.floor(c.height / 2)); g.restore();
  }
  for (const l of J.luch) if (l.estado === 'especial' && (l.p.id === 'mila' || l.p.id === 'pascu')) {
    // Mila con su trompetilla, Pascu soplando la cerbatana
    const c = l.p.id === 'mila' ? HD.trompetilla() : HD.cerbatana(), boca = l.p.id === 'mila' ? 14 : 4;
    g.save(); g.translate(Math.round(l.x - cam + l.mira * boca * l.s), Math.round(l.y - l.alto + (l.p.id === 'mila' ? 6 : 20))); g.scale(l.mira, 1); g.drawImage(c, 0, 0); g.restore();
  }
  for (const l of J.luch) if (l.chocolate > 0 && l.estado !== 'ko') {
    // la coca de chocolate de Paquita se queda pegada a la cara
    const c = HD.manchaChoco(l.lado);
    g.save(); g.globalAlpha = Math.min(1, l.chocolate / 30); g.drawImage(c, Math.round(l.x - cam - c.width / 2), Math.round(l.y - l.alto - 8)); g.restore();
  }
  for (const c of J.carteles) dibujaCartel(g, Math.round(c.x - cam), Math.round(c.y), c.txt);
  for (const p of J.proj) {
    const px = Math.round(p.x - cam), py = Math.round(p.y);
    if (p.retraso > 0) continue;
    // estela: copias que se van apagando detrás
    if (!p.visual && p.tipo !== 'onda' && p.tipo !== 'ja' && p.estela) {
      p.estela.forEach((q, i) => {
        if (i % 2) return;
        g.save(); g.globalAlpha = 0.15 + i * 0.07;
        dibujaProyectilHD(g, p, q.x - cam, q.y, 0.7 + i * 0.05);
        g.restore();
      });
    }
    if (p.tipo === 'onda') { dibujaOnda(g, px, py, p.r, Math.sign(p.vx), p.txt, p.cols); continue; }
    if (p.tipo === 'ja') { escribe(g, '¡JA!', px, py - 7, { esc: 3, col: DEGRADADO.rosa, alinea: 'centro' }); continue; }
    if (p.tipo === 'paella' || p.tipo === 'coca') { g.save(); g.globalAlpha = 0.4; g.translate(px, SUELO + 1); g.scale(4, 1); disco(g, 0, 0, 10, '#1a1010'); g.restore(); }
    if (p.tipo === 'olla') for (let i = 0; i < 5; i++) {   // vapor del cocido
      const o = Math.sin(J.frames * 0.2 + i * 1.7) * 3, yy = py - 38 - ((J.frames + i * 7) % 24);
      g.save(); g.globalAlpha = 0.8 - ((J.frames + i * 7) % 24) / 30; disco(g, px - 16 + i * 8 + o, yy, 3.5, '#f4f4fa'); disco(g, px - 17 + i * 8 + o, yy - 1, 2, '#ffffff'); g.restore();
    }
    dibujaProyectilHD(g, p, px, py);
  }
  // cajas de la farmacia (con su sombra en el suelo avisando)
  for (const c of J.cajas) {
    const x = Math.round(c.x - cam), cj = HD.caja();
    if (!c.suelo) { const k = Math.max(0.2, Math.min(1, (c.y + 40) / (SUELO + 40))); g.save(); g.globalAlpha = 0.45; g.translate(x, SUELO + 1); g.scale(2.2 * k, 0.5); disco(g, 0, 0, 10, '#000'); g.restore(); }
    g.save(); if (c.suelo > 60) g.globalAlpha = (90 - c.suelo) / 30;
    g.translate(x, Math.round(c.y)); g.rotate(c.ang); g.drawImage(cj, -20, -17); g.restore();
  }
  // bolas de fuego
  for (const b of J.bolas) {
    if (b.t < 0) continue;
    const r = b.max * Math.min(1, 0.35 + b.t / 8) * (b.t > 20 ? 1 + (b.t - 20) * 0.02 : 1), x = Math.round(b.x - cam), y = Math.round(b.y);
    const fase = Math.min(b.cols.length - 1, Math.floor(b.t / 6));
    g.save(); if (b.t > 22) g.globalAlpha = Math.max(0, 1 - (b.t - 22) / 12);
    disco(g, x, y, r, b.cols[Math.min(b.cols.length - 1, fase + 1)]);
    disco(g, x - r * 0.12, y - r * 0.12, r * 0.72, b.cols[fase]);
    if (fase < 3) disco(g, x - r * 0.2, y - r * 0.2, r * 0.4, b.cols[Math.max(0, fase - 1)]);
    g.restore();
  }
  // ondas expansivas
  for (const o of J.ondas) {
    g.save(); g.globalAlpha = Math.max(0, 1 - o.r / o.max);
    g.fillStyle = o.col;
    const n = Math.max(12, Math.round(o.r * 0.9));
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      g.fillRect(Math.round(o.x - cam + Math.cos(a) * o.r), Math.round(o.y + Math.sin(a) * o.r * 0.6), o.grosor, o.grosor);
    }
    g.restore();
  }
  for (const c of J.chispas) {
    if (c.grande) { g.save(); g.translate(Math.round(c.x - cam), Math.round(c.y)); g.scale(2, 2); dibujaChispa(g, 0, 0, c.t / 1.6, c.tipo); g.restore(); }
    else dibujaChispa(g, c.x - cam, c.y, c.t, c.tipo);
  }
  for (const p of J.part) rect(g, p.x - cam, p.y, p.tam, p.tam, p.col);
  for (const t of J.textos) {
    if (t.vida < 12 && t.vida % 2) continue;
    escribe(g, t.txt, Math.round(t.x - cam), Math.round(t.y), { esc: t.esc, col: t.col, alinea: 'centro' });
  }
  g.restore();
}

// Sprite en alta resolución de un proyectil (o null si se dibuja a la antigua)
function spriteDe(p) {
  switch (p.tipo) {
    case 'aceituna': return HD.aceituna();
    case 'bloque': return HD.bloque(p.bloque);
    case 'tnt': return HD.tnt(p.mecha > 0 && p.mecha % 10 < 5);
    case 'olla': return HD.olla();
    case 'garbanzo': return HD.garbanzo();
    case 'tocino': return HD.tocino();
    case 'ajedrez': return HD.ajedrez(p.pieza, p.negra);
    case 'fanta': return HD.fanta();
    case 'marisco': return HD.marisco(p.color, p.gorda ? 2 : 1);
    case 'chupito': return HD.chupito(Math.floor(p.giro / 5) % 2);
    case 'nota': return HD.nota(Math.floor(p.giro / 6) % 2);
    case 'amplificador': return HD.ampli(Math.floor(p.giro / 3) % 2);
    case 'dardo': return HD.dardo();
    case 'paella': return HD.paella(Math.floor(p.giro / 2) % 8);
    case 'verdura': return HD.verdura(p.color);
    case 'coca': return HD.coca();
    case 'porro': return HD.porro(Math.floor(p.giro / 4) % 2);
    case 'patin': return HD.patin();
    case 'radio': return HD.radio(Math.floor(p.giro / 4) % 2);
    case 'notac': return HD.notaColor(p.color);
    case 'estrella': return HD.estrella(p.color);
    case 'pico': return HD.pico();
    case 'arcoiris': return HD.arcoiris();
    case 'rotulador': return HD.rotulador(p.color);
    case 'fuego': return HD.bolaFuegoHD(Math.floor(p.giro / 4) % 2);
    case 'gondolero': return HD.gondolero();
    case 'casco': return HD.casco();
    case 'balon': return HD.balon(p.k || 1);
    case 'llave': return HD.llave();
    case 'sushi': return HD.sushi(p.color);
    case 'esfera': return HD.esfera(p.k || 1);
    case 'pintura': return HD.pintura(p.color);
    case 'monitor': return HD.monitor();
    case 'cerdito': return HD.cerdito(Math.floor(p.giro / 5) % 2);
    case 'marciano': return HD.marciano(p.v, Math.floor(p.giro / 12) % 2);
    case 'insta': return HD.insta();
    case 'gafasNat': return HD.gafasNat();
    case 'bici': return HD.bici(Math.floor(p.giro / 3) % 4);
    case 'zapatilla': return HD.zapatilla();
    case 'lata': return HD.lata();
    case 'trasto': return HD.trasto(p.v);
    case 'pez': return HD.pez(Math.floor(p.giro / 5) % 2);
    case 'perdigon': return HD.perdigon();
    case 'cartelLim': return HD.cartelLim();
    case 'numeroTel': return HD.numeroTel();
    case 'piedra': return HD.piedra(p.v);
    case 'blabla': return HD.blabla(p.v);
    case 'comida': return HD.comida(p.v);
    case 'seVende': return HD.seVende();
    case 'cae': return HD[p.sprite]();
  }
  return null;
}
const GIRA_90 = ['lata', 'trasto', 'piedra', 'comida', 'zapatilla', 'gafasNat', 'balon', 'llave', 'sushi', 'pintura', 'monitor', 'casco', 'gondolero', 'aceituna', 'bloque', 'fanta', 'verdura', 'garbanzo', 'tocino', 'ajedrez', 'chupito', 'patin', 'pico', 'estrella'];   // giran a cuartos de vuelta
const MIRA_DIR = ['pez', 'cerdito', 'bici', 'dardo', 'porro', 'coca', 'arcoiris', 'fuego', 'rotulador'];                                         // apuntan hacia donde van
// Dibuja el proyectil centrado en (x, y), con escala k (para la estela)
function dibujaProyectilHD(g, p, x, y, k = 1) {
  const c = spriteDe(p);
  g.save(); g.translate(Math.round(x), Math.round(y));
  if (!c) { g.scale((p.esc || 2) * k, (p.esc || 2) * k); dibujaProyectil(g, p); g.restore(); return; }
  const d = Math.sign(p.vx) || 1;
  if (GIRA_90.includes(p.tipo) || (p.tipo === 'marisco' && !p.gorda)) g.rotate(Math.floor(p.giro / 6) * Math.PI / 2 * d);
  if (MIRA_DIR.includes(p.tipo) && d < 0) g.scale(-1, 1);
  if (k !== 1) g.scale(k, k);
  g.drawImage(c, -Math.floor(c.width / 2), -Math.floor(c.height / 2));
  g.restore();
}
// Proyectiles antiguos que aún se dibujan con primitivas pequeñas
function dibujaProyectil(g, p) {
  switch (p.tipo) {
    case 'destello': dibujaDestello(g, 0, 0, p.giro); return;
    case 'gafas': dibujaGafas(g, 0, 0, p.giro); return;
    case 'flor': dibujaFlor(g, 0, 0, p.color, p.giro); return;
  }
}

// Ondas de sonido de la trompetilla de Mila: arcos gordos que crecen
function dibujaOnda(g, x, y, r, dir, txt = '¿QUÉ?', cols = ['#ffffff', '#fff6c0', '#ffd23f', '#ff9f1c', '#e85d04']) {
  for (let k = 0; k < 5; k++) {
    for (const dd of [0, 4]) {
      const rr = r - k * 8 - dd; if (rr < 4) continue;
      const paso = 1.2 / rr;
      for (let a = -1.05; a <= 1.05; a += paso) rect(g, Math.round(x + dir * Math.cos(a) * rr - dir * r * 0.5), Math.round(y + Math.sin(a) * rr), 2, 2, dd ? cols[Math.min(4, k + 1)] : cols[k]);
    }
  }
  if (txt) escribe(g, txt, x - dir * r * 0.1, y - 6, { esc: 2, col: DEGRADADO.oro, alinea: 'centro' });
}
// Cartel de la inmobiliaria
function dibujaCartel(g, x, y, txt) {
  rect(g, x - 1, y - 40, 3, 40, '#5a3a20'); rect(g, x, y - 40, 1, 40, '#8a6040');
  rect(g, x - 26, y - 56, 52, 18, CONTORNO); rect(g, x - 25, y - 55, 50, 16, '#ffffff'); rect(g, x - 25, y - 55, 50, 2, '#e8382e');
  escribe(g, txt, x, y - 50, { col: '#e8382e', borde: null, alinea: 'centro' });
}

// Gafas de sol de Tere girando
function dibujaGafas(g, x, y, t) {
  const f = Math.floor(t / 4) % 4;
  if (f % 2 === 0) { rect(g, x - 8, y - 3, 7, 6, '#2a1a14'); rect(g, x + 1, y - 3, 7, 6, '#2a1a14'); rect(g, x - 7, y - 2, 5, 4, '#4a4058'); rect(g, x + 2, y - 2, 5, 4, '#4a4058'); rect(g, x - 1, y - 2, 2, 1, '#2a1a14'); rect(g, x - 6, y - 2, 2, 1, '#9a90b0'); }
  else { rect(g, x - 2, y - 7, 4, 14, '#2a1a14'); rect(g, x - 1, y - 6, 2, 12, '#6a4a3a'); }
}
// Flor que cae girando
function dibujaFlor(g, x, y, c, t) {
  const col = ['#ff6f91', '#ffd23f', '#ffffff'][c], o = Math.floor(t / 6) % 2;
  for (const [dx, dy] of o ? [[0, -3], [3, 0], [0, 3], [-3, 0]] : [[2, -2], [2, 2], [-2, 2], [-2, -2]]) disco(g, x + dx, y + dy, 2.2, col);
  disco(g, x, y, 1.6, '#e08a20'); rect(g, x, y + 4, 1, 3, '#4e8a2e');
}


function dibujaEstrellitas(g, x, y, t) {
  for (let i = 0; i < 3; i++) {
    const a = t * 0.12 + i * 2.1, ex = Math.round(x + Math.cos(a) * 12), ey = Math.round(y + Math.sin(a) * 4);
    rect(g, ex, ey - 2, 1, 5, '#ffe066'); rect(g, ex - 2, ey, 5, 1, '#ffe066'); rect(g, ex, ey, 1, 1, '#ffffff');
  }
}

// Destello de las gafas de sol de Mila: estrella que parpadea
function dibujaDestello(g, x, y, t) {
  const l = 5 + (t % 4 < 2 ? 2 : 0);
  trazo(g, x - l, y, x + l, y, 1, '#fff6c0'); trazo(g, x, y - l, x, y + l, 1, '#fff6c0');
  trazo(g, x - 3, y - 3, x + 3, y + 3, 0.6, '#ffe066'); trazo(g, x - 3, y + 3, x + 3, y - 3, 0.6, '#ffe066');
  disco(g, x, y, 2.5, '#ffffff');
}

function barra(g, x, y, w, h, frac, fracRoja, deDerecha) {
  rect(g, x - 2, y - 2, w + 4, h + 4, CONTORNO);
  rect(g, x - 1, y - 1, w + 2, h + 2, '#c8b88a');
  rect(g, x, y, w, h, '#3a0e16');
  const wr = Math.round(w * fracRoja), wa = Math.round(w * frac);
  rect(g, deDerecha ? x : x + w - wr, y, wr, h, '#e8382e');
  const ax = deDerecha ? x : x + w - wa;
  rect(g, ax, y, wa, h, '#f0c419');
  rect(g, ax, y, wa, 2, '#fff28a');
  rect(g, ax, y + h - 2, wa, 2, '#c08a10');
}

function dibujaHUD(g) {
  J.luch.forEach((l, i) => {
    const izq = i === 0;
    // retrato pequeño
    const gesto = ['golpe', 'ko'].includes(l.estado) ? 'dolor' : l.estado === 'gana' ? 'grito' : l.vida < 25 ? 'atras' : 'normal';
    const cara = caraCanvas(l.p.id, 'juego', gesto);
    g.save();
    if (izq) g.drawImage(cara, 2, 1);
    else { g.translate(ANCHO - 2, 0); g.scale(-1, 1); g.drawImage(cara, 0, 1); }
    g.restore();
    // vida
    const bx = izq ? 40 : ANCHO - 40 - 160;
    barra(g, bx, 10, 160, 10, Math.max(0, l.vida) / 100, Math.max(0, l.vidaRoja) / 100, !izq);
    escribe(g, l.p.nombre, izq ? bx : bx + 160, 26, { col: '#ffffff', alinea: izq ? 'izq' : 'der' });
    // rondas ganadas
    for (let k = 0; k < 2; k++) {
      const rx = izq ? bx + 152 - k * 12 : bx + 2 + k * 12;
      const gano = k < J.victorias[i];
      rect(g, rx - 1, 25, 10, 9, CONTORNO);
      rect(g, rx, 26, 8, 7, gano ? '#ffe066' : '#3a3a4a');
      if (gano) { rect(g, rx + 2, 28, 1, 2, '#b06000'); rect(g, rx + 3, 30, 1, 1, '#b06000'); rect(g, rx + 4, 28, 1, 2, '#b06000'); rect(g, rx + 5, 27, 1, 2, '#b06000'); }
    }
    // barra de super
    const ex = izq ? 8 : ANCHO - 8 - 110, lleno = l.energia >= 100;
    rect(g, ex - 2, 254, 114, 10, CONTORNO);
    rect(g, ex, 256, 110, 6, '#1a1a3a');
    const ew = Math.round(110 * l.energia / 100);
    const col = lleno ? (J.frames % 16 < 8 ? '#4cc9f0' : '#f72585') : '#4361ee';
    rect(g, izq ? ex : ex + 110 - ew, 256, ew, 6, col);
    rect(g, izq ? ex : ex + 110 - ew, 256, ew, 1, '#ffffff55');
    const tecla = l.cpu || CONTROL() === 'tactil' ? '' : CONTROL() === 'mando' ? ' Y' : (J.modo === 1 || izq ? ' J' : ' SHIFT');
    escribe(g, lleno ? `¡SUPER!${tecla}` : 'SUPER', izq ? ex : ex + 110, 244, { col: lleno ? '#ffffff' : '#9a9ac0', alinea: izq ? 'izq' : 'der' });
  });
  // emblema K.O. y reloj
  rect(g, ANCHO / 2 - 14, 7, 28, 16, CONTORNO);
  rect(g, ANCHO / 2 - 13, 8, 26, 14, '#b5202e');
  escribe(g, 'KO', ANCHO / 2, 12, { col: DEGRADADO.oro, alinea: 'centro' });
  escribe(g, String(Math.max(0, J.tiempo)).padStart(2, '0'), ANCHO / 2, 28, { esc: 2, col: J.tiempo <= 10 && J.frames % 30 < 15 ? DEGRADADO.fuego : DEGRADADO.oro, alinea: 'centro' });
}

function dibujaPelea(g) {
  dibujaMundo(g);
  if (Escenario.id === 'farmacia') dibujaLuzFarmacia(g);
  if (J.disco) {   // focos de colores y la bola de discoteca bajando
    const d = J.disco, k = Math.min(1, d.t / 25) * (d.t > 170 ? Math.max(0, (190 - d.t) / 20) : 1);
    g.save(); g.globalAlpha = 0.28 * k;
    const cols = ['#ff3a8a', '#3ac0ff', '#ffd23f', '#8a3aff', '#3aff8a'];
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 2 + Math.sin(J.frames * 0.04 + i * 1.3) * 0.9;
      g.fillStyle = cols[i % 5]; g.beginPath(); g.moveTo(ANCHO / 2, 68);
      g.lineTo(ANCHO / 2 + Math.cos(a - 0.12) * 400, 68 + Math.sin(a - 0.12) * 400); g.lineTo(ANCHO / 2 + Math.cos(a + 0.12) * 400, 68 + Math.sin(a + 0.12) * 400); g.fill();
    }
    g.globalAlpha = k;
    const b = HD.bolaDisco(Math.floor(J.frames / 4) % 8);
    g.drawImage(b, Math.round(ANCHO / 2 - b.width / 2), Math.round(-84 + Math.min(1, d.t / 25) * 100));
    g.restore();
  }
  if (J.flash) { g.save(); g.globalAlpha = 0.85 * J.flash.t / J.flash.max; g.fillStyle = J.flash.col; g.fillRect(0, 0, ANCHO, ALTO); g.restore(); }
  dibujaHUD(g);
  if (J.superFlash) {
    const sf = J.superFlash, f = sf.f, k = 1 - sf.t / 55;
    const col = f.lado === 0 ? ['#2a4bd6', '#4cc9f0'] : ['#c7106a', '#ff6fb5'];
    const y0 = 92;
    rect(g, 0, y0, ANCHO, 86, col[0]);
    for (let i = 0; i < ANCHO; i += 8) rect(g, (i + J.frames * 6) % ANCHO, y0 + 8 + (i % 70), 5, 1, col[1]);
    rect(g, 0, y0, ANCHO, 2, '#ffffff'); rect(g, 0, y0 + 84, ANCHO, 2, '#ffffff');
    const r = retrato(f.p, 'retrato');
    const desde = f.lado === 0 ? -r.width : ANCHO, hasta = f.lado === 0 ? 40 : ANCHO - 40 - r.width;
    const x = Math.round(desde + (hasta - desde) * Math.min(1, k * 4));
    g.save();
    if (f.lado === 0) g.drawImage(r, x, y0 + 86 - r.height);
    else { g.translate(x + r.width, 0); g.scale(-1, 1); g.drawImage(r, 0, y0 + 86 - r.height); }
    g.restore();
    escribe(g, f.p.super, f.lado === 0 ? 290 : 190, y0 + 34, { esc: 3, col: DEGRADADO.oro, alinea: 'centro', sombra: true });
  }
  if (J.anuncio) {
    const a = J.anuncio, cabe = Math.max(2, Math.floor((ANCHO - 20) / anchoTexto(a.txt, 1)));
    const esc = Math.min(cabe, Math.max(4, 9 - Math.floor(a.t / 2)));
    if (!(a.t > 60 && a.t % 4 < 2)) escribe(g, a.txt, ANCHO / 2, 110 - esc * 3, { esc, col: a.col, alinea: 'centro', sombra: true });
  }
  if (J.pausa) {
    g.fillStyle = 'rgba(10,8,30,.7)'; g.fillRect(0, 0, ANCHO, ALTO);
    escribe(g, 'PAUSA', ANCHO / 2, 110, { esc: 4, col: DEGRADADO.oro, alinea: 'centro', sombra: true });
    escribe(g, 'P O ESC PARA SEGUIR', ANCHO / 2, 150, { alinea: 'centro' });
  }
}

// Penumbra del sótano y halo de la bombilla; cuando parpadea, todo se queda casi a oscuras
function dibujaLuzFarmacia(g) {
  const l = Escenario.luz(J.frames), bx = Math.round(320 - J.cam), by = 45;
  g.save();
  g.globalAlpha = 0.16 + (1 - l) * 0.62; g.fillStyle = '#0a0612'; g.fillRect(0, 0, ANCHO, ALTO);
  if (l > 0.5) {
    g.globalCompositeOperation = 'lighter';
    for (let r = 70; r > 8; r -= 12) { g.globalAlpha = 0.05; disco(g, bx, by, r, '#ffd890'); }
    g.globalAlpha = 0.9; disco(g, bx, by, 4, '#fff6d0');
  }
  g.restore();
}

// --- Menús -----------------------------------------------------------
function fondoRayas(g, c1, c2) {
  rect(g, 0, 0, ANCHO, ALTO, c1);
  g.fillStyle = c2;
  const d = J.frames % 32;
  for (let y = 0; y < ALTO; y++) for (let x = -32; x < ANCHO + 32; x += 32) g.fillRect(x + ((y + d) % 32) - 16, y, 12, 1);
}

function dibujaTitulo(g) {
  Escenario.dibuja(g, 80, J.frames, 0.45);
  const b = Math.round(Math.sin(J.frames * 0.05) * 3);
  // dos luchadores al azar, que van cambiando cada pocos segundos
  if (!J.portada || J.frames % 300 === 0) {
    const lista = PERSONAJES.map((p, i) => i).filter(disponible);
    const a = Math.floor(Math.random() * lista.length);
    let c = Math.floor(Math.random() * Math.max(1, lista.length - 1)); if (c >= a && lista.length > 1) c++;   // si solo hay uno, sale él dos veces
    J.portada = [lista[a], lista[c]];
  }
  const r0 = retrato(PERSONAJES[J.portada[0]], 'retrato'), r1 = retrato(PERSONAJES[J.portada[1]], 'retrato');
  const entra = Math.min(1, (J.frames % 300) / 20), dx = Math.round((1 - entra) * 140);
  g.drawImage(r0, 24 - dx, 96 + b);
  g.save(); g.translate(ANCHO - 24 + dx, 0); g.scale(-1, 1); g.drawImage(r1, 0, 96 - b); g.restore();
  escribe(g, "LOCALITO'S", ANCHO / 2, 22, { esc: 6, col: DEGRADADO.fuego, alinea: 'centro', sombra: true });
  escribe(g, 'FIGHT', ANCHO / 2, 76, { esc: 5, col: DEGRADADO.oro, alinea: 'centro', sombra: true });
  escribe(g, 'LUCHA LIBRE', ANCHO / 2, 122, { col: '#ff9f1c', alinea: 'centro' });
  if (HAY_BATALLA) escribe(g, 'BATALLA: PEQUEÑOS CONTRA MAYORES', ANCHO / 2, 166, { col: '#ff9f1c', alinea: 'centro' });
  ['1 JUGADOR', '2 JUGADORES', '1 JUGADOR', '2 JUGADORES'].slice(0, OPCIONES()).forEach((t, i) => {
    const sel = J.menuSel === i, y = 134 + i * 14 + (i >= 2 ? 16 : 0);
    escribe(g, t, ANCHO / 2, y, { col: sel ? '#ffffff' : '#7a7a9a', alinea: 'centro' });
    if (sel && J.frames % 30 < 20) escribe(g, '▶', ANCHO / 2 - anchoTexto(t, 1) / 2 - 10, y, { col: '#ffe066' });
  });
  if (J.frames % 60 < 40) escribe(g, PULSA(), ANCHO / 2, 208, { col: '#ffe066', alinea: 'centro' });
  const lineas = {
    teclado: ['J1: A D W S MOVER · F PUÑO · G PATADA · H ESPECIAL · J SUPER', 'J2: FLECHAS · , PUÑO · . PATADA · - ESPECIAL · SHIFT SUPER'],
    mando: ['MANDO: A PUÑO · B PATADA · X ESPECIAL · Y SÚPER', 'CRUCETA O STICK PARA MOVERSE · START PAUSA'],
    tactil: ['CRUCETA PARA MOVERSE · BOTONES PARA PELEAR', 'II PAUSA · X VOLVER · ARRIBA A LA DERECHA, PANTALLA COMPLETA'],
  }[CONTROL()];
  escribe(g, lineas[0], ANCHO / 2, 222, { col: '#d8d8f0', alinea: 'centro' });
  escribe(g, lineas[1], ANCHO / 2, 234, { col: '#d8d8f0', alinea: 'centro' });
  escribe(g, `M: MÚSICA ${Musica.activa ? 'SÍ' : 'NO'}`, ANCHO / 2, 254, { col: '#8a8ab0', alinea: 'centro' });
}

// Elegir luchador, al estilo de las recreativas: rejilla de caras en el centro y
// el retrato grande de cada jugador a los lados
const sombras = new Map();
function sombraDe(c) {   // silueta oscura de un dibujo (para los secretos bloqueados)
  if (sombras.has(c)) return sombras.get(c);
  const s = lienzo(c.width, c.height), sg = s.getContext('2d');
  sg.drawImage(c, 0, 0); sg.globalCompositeOperation = 'source-atop'; sg.fillStyle = '#0a0a18'; sg.fillRect(0, 0, c.width, c.height);
  sombras.set(c, s); return s;
}
function candado(g, x, y) {
  g.strokeStyle = '#c8c8d4'; g.lineWidth = 1.5; g.beginPath(); g.arc(x + 4, y + 4, 2.6, Math.PI, 0); g.stroke();
  rect(g, x, y + 4, 8, 6, '#ffd23f'); rect(g, x, y + 4, 8, 1, '#fff0a0'); rect(g, x + 3, y + 6, 2, 2, '#5a3a08');
}

function dibujaSeleccion(g) {
  fondoRayas(g, '#141432', '#1c1c44');
  let titulo = 'ELIGE LUCHADOR';
  if (J.modo === 1) titulo = J.selPaso === 0 ? 'ELIGE TU LUCHADOR' : 'ELIGE A TU RIVAL';
  escribe(g, titulo, ANCHO / 2, 8, { esc: 2, col: DEGRADADO.oro, alinea: 'centro', sombra: true });

  // rejilla: los normales arriba y, separada, la fila especial
  const filas = FILAS_NORMALES + Math.ceil(ESPECIALES.length / SEL_COLS), tw = 30, th = 36, hueco = 2, sep = 12;
  const gw = SEL_COLS * tw + (SEL_COLS - 1) * hueco, x0 = Math.round((ANCHO - gw) / 2), y0 = 36;
  const pos = i => { const [c, f] = casilla(i); return [Math.round(x0 + c * (tw + hueco)), y0 + f * (th + hueco) + (f >= FILAS_NORMALES ? sep : 0)]; };
  const altoN = FILAS_NORMALES * (th + hueco) - hueco;
  rect(g, x0 - 4, y0 - 4, gw + 8, altoN + 8, '#0c0c22');
  if (ESPECIALES.length) {
    const ye = y0 + altoN + hueco + sep, altoE = (filas - FILAS_NORMALES) * (th + hueco) - hueco;
    const ancho = Math.min(SEL_COLS, ESPECIALES.length) * (tw + hueco) - hueco, xe = Math.round(x0 + (gw - ancho) / 2);
    rect(g, xe - 5, ye - 5, ancho + 10, altoE + 10, '#ffd23f'); rect(g, xe - 4, ye - 4, ancho + 8, altoE + 8, '#2a1a08');
    escribe(g, 'ESPECIALES', ANCHO / 2, ye - 13, { col: DEGRADADO.oro, alinea: 'centro' });
  }
  for (const i of ORDEN_SEL) {
    const [x, y] = pos(i), elegido = J.sel.some((sel, k) => sel.i === i && (J.modo === 2 || k <= J.selPaso));
    const vale = disponible(i), esP = i < PERSONAJES.length;
    rect(g, x - 1, y - 1, tw + 2, th + 2, CONTORNO);
    rect(g, x, y, tw, th, vale ? (elegido ? '#3a3a7a' : '#2a2a5a') : '#1a1a2a');
    for (let yy = y; yy < y + th; yy += 4) rect(g, x, yy, tw, 1, vale ? '#30306a' : '#1e1e30');
    if (esP) {
      const c = vale ? caraCanvas(PERSONAJES[i].id, 'juego') : sombraDe(caraCanvas(PERSONAJES[i].id, 'juego'));
      g.save(); g.beginPath(); g.rect(x, y, tw, th); g.clip();
      g.drawImage(c, x + Math.floor((tw - c.width) / 2), y + th - c.height + 2);
      g.restore();
      if (!vale) candado(g, x + tw - 11, y + 3);
    } else escribe(g, '?', x + tw / 2, y + 14, { esc: 2, col: '#4a4a6a', alinea: 'centro' });
  }
  // cursores (1P azul, 2P rosa; si coinciden, uno por fuera del otro)
  J.sel.forEach((s, k) => {
    const visible = J.modo === 2 || k <= J.selPaso;
    if (!visible || (!s.ok && J.frames % 16 >= 12)) return;
    const [x, y] = pos(s.i), col = k === 0 ? '#4cc9f0' : '#f72585', m = k === 0 ? 1 : 3;
    g.fillStyle = col;
    g.fillRect(x - m - 1, y - m - 1, tw + 2 * m + 2, 2); g.fillRect(x - m - 1, y + th + m - 1, tw + 2 * m + 2, 2);
    g.fillRect(x - m - 1, y - m - 1, 2, th + 2 * m + 2); g.fillRect(x + tw + m - 1, y - m - 1, 2, th + 2 * m + 2);
    const etiqueta = J.modo === 1 ? (k === 0 ? 'TÚ' : 'CPU') : `${k + 1}P`;
    rect(g, x + (k === 0 ? -m - 1 : tw - 13 + m), y - m - 8, 15, 8, col);
    escribe(g, etiqueta, x + (k === 0 ? -m + 6 : tw - 6 + m), y - m - 6, { col: '#ffffff', alinea: 'centro', borde: null });
  });
  escribe(g, 'VS', ANCHO / 2, y0 + filas * (th + hueco) + sep + 8, { esc: 4, col: DEGRADADO.fuego, alinea: 'centro', sombra: true });

  // retratos grandes a los lados, con nombre y poderes debajo
  J.sel.forEach((s, k) => {
    const visible = J.modo === 2 || k <= J.selPaso;
    const izq = k === 0, col = izq ? '#4cc9f0' : '#f72585';
    const pw = 136, ph = 158, px = izq ? 6 : ANCHO - 6 - pw, py = 34;
    rect(g, px - 2, py - 2, pw + 4, ph + 4, col);
    rect(g, px, py, pw, ph, izq ? '#1d2f6e' : '#5e1440');
    for (let y = py; y < py + ph; y += 3) rect(g, px, y, pw, 1, izq ? '#22377e' : '#6a184a');
    const tx = izq ? px : px + pw, al = izq ? 'izq' : 'der';
    if (!visible) { escribe(g, J.modo === 1 ? 'CPU' : '2P', px + pw / 2, py + 70, { esc: 3, col: '#ffffff44', alinea: 'centro' }); return; }
    if (s.i < PERSONAJES.length && !disponible(s.i)) {   // secreto aún bloqueado: solo la silueta
      const r = sombraDe(retrato(PERSONAJES[s.i], 'grande'));
      g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip();
      const rx = Math.round(px + (pw - r.width) / 2);
      if (izq) g.drawImage(r, rx, py + ph - r.height); else { g.translate(rx + r.width, 0); g.scale(-1, 1); g.drawImage(r, 0, py + ph - r.height); }
      g.restore();
      escribe(g, '?', px + pw / 2, py + 50, { esc: 6, col: '#ffffff55', alinea: 'centro' });
      const faltan = Desbloqueo.faltan(PERSONAJES[s.i]);
      escribe(g, '¿QUIÉN SERÁ?', tx, py + ph + 10, { esc: 2, col: DEGRADADO.oro, alinea: al, sombra: true });
      escribe(g, 'BLOQUEADO', tx, py + ph + 28, { col: '#ff6a6a', alinea: al });
      escribe(g, `JUGAD ${faltan} COMBATE${faltan === 1 ? '' : 'S'} MÁS`, tx, py + ph + 40, { col: '#ffe066', alinea: al });
      return;
    }
    if (s.i < PERSONAJES.length) {
      const p = PERSONAJES[s.i], r = retrato(p, 'grande');
      g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip();
      const rx = Math.round(px + (pw - r.width) / 2);
      if (izq) g.drawImage(r, rx, py + ph - r.height);
      else { g.translate(rx + r.width, 0); g.scale(-1, 1); g.drawImage(r, 0, py + ph - r.height); }
      g.restore();
      if (s.ok) { rect(g, px, py + 4, pw, 14, '#00000088'); escribe(g, '¡LISTO!', px + pw / 2, py + 8, { col: DEGRADADO.verde, alinea: 'centro' }); }
      escribe(g, p.nombre, tx, py + ph + 10, { esc: anchoTexto(p.nombre, 2) > pw ? 1 : 2, col: DEGRADADO[p.tema], alinea: al, sombra: true });
      escribe(g, parte(p.apodo, pw)[0], tx, py + ph + 28, { col, alinea: al });
      escribe(g, ({ teclado: 'H', mando: 'X', tactil: 'ESPEC.' })[CONTROL()] + ': ' + p.especial, tx, py + ph + 40, { col: '#ffe066', alinea: al });
      escribe(g, ({ teclado: 'J', mando: 'Y', tactil: 'SÚPER' })[CONTROL()] + ': ' + p.super, tx, py + ph + 51, { col: '#ffe066', alinea: al });
    } else {
      escribe(g, '?', px + pw / 2, py + 50, { esc: 6, col: '#ffffff33', alinea: 'centro' });
      escribe(g, BLOQUEADOS[s.i - PERSONAJES.length], tx, py + ph + 10, { esc: 2, col: '#8a8aa8', alinea: al });
      escribe(g, 'PRÓXIMAMENTE', tx, py + ph + 28, { col: '#8a8aa8', alinea: al });
    }
  });
  const ayuda = J.modo === 1 || CONTROL() !== 'teclado' ? AYUDA_MENU() : 'J1: WASD Y F · J2: FLECHAS Y , · PATADA PARA CAMBIAR';
  escribe(g, ayuda, ANCHO / 2, 260, { col: '#a0a0c8', alinea: 'centro' });
}

function dibujaEscenario(g) {
  fondoRayas(g, '#141432', '#1c1c44');
  escribe(g, 'ELIGE ESCENARIO', ANCHO / 2, 8, { esc: 2, col: DEGRADADO.oro, alinea: 'centro', sombra: true });
  // rejilla de 3 columnas: cada miniatura con su nombre debajo
  const hueco = 14, w = 138, h = Math.round(w * ALTO / ANCHO), alto = h + 26;
  const x0 = Math.round((ANCHO - (ESC_COLS * w + (ESC_COLS - 1) * hueco)) / 2), yTop = 34;
  ESCENARIOS.forEach((e, i) => {
    const x = x0 + (i % ESC_COLS) * (w + hueco), y0 = yTop + Math.floor(i / ESC_COLS) * (alto + 8), sel = i === J.escenario;
    const y = y0 - (sel ? 2 : 0);
    rect(g, x - 2, y - 2, w + 4, h + 4, CONTORNO);
    g.drawImage(Escenario.miniatura(i, w, J.frames), 0, 0, ANCHO, ALTO, x, y, w, h);
    if (!sel) { g.fillStyle = 'rgba(10,8,30,.55)'; g.fillRect(x, y, w, h); }
    if (sel && J.frames % 16 < 12) {
      g.fillStyle = '#ffe066';
      g.fillRect(x - 4, y - 4, w + 8, 2); g.fillRect(x - 4, y + h + 2, w + 8, 2);
      g.fillRect(x - 4, y - 4, 2, h + 8); g.fillRect(x + w + 2, y - 4, 2, h + 8);
    }
    escribe(g, e.nombre, x + w / 2, y0 + h + 9, { col: sel ? DEGRADADO.oro : '#9a9aba', alinea: 'centro', sombra: sel });
  });
  escribe(g, AYUDA_MENU(), ANCHO / 2, 258, { col: '#a0a0c8', alinea: 'centro' });
}

function dibujaVS(g) {
  const k = Math.min(1, J.faseT / 16);
  rect(g, 0, 0, ANCHO, ALTO, '#0c0c1c');
  // dos mitades en diagonal
  for (let y = 0; y < ALTO; y++) {
    const corte = Math.round(ANCHO / 2 + 40 - y * 80 / ALTO);
    rect(g, 0, y, corte, 1, y % 4 < 2 ? '#2a4bd6' : '#2443c4');
    rect(g, corte, y, ANCHO - corte, 1, y % 4 < 2 ? '#c7106a' : '#b50e60');
    rect(g, corte - 1, y, 3, 1, '#ffffff');
  }
  const a = PERSONAJES[J.sel[0].i], b = PERSONAJES[J.sel[1].i];
  const ra = retrato(a, 'retrato'), rb = retrato(b, 'retrato');
  const xa = Math.round(-ra.width * 2 + (40 + ra.width * 2) * k), xb = Math.round(ANCHO + (-40 - rb.width * 2) * k);
  g.save(); g.translate(xa, ALTO - ra.height * 2 - 30); g.scale(2, 2); g.drawImage(ra, 0, 0); g.restore();
  g.save(); g.translate(xb + rb.width * 2 + 0, ALTO - rb.height * 2 - 30); g.scale(-2, 2); g.drawImage(rb, 0, 0); g.restore();
  rect(g, 0, ALTO - 30, ANCHO, 30, '#0c0c1c');
  escribe(g, a.nombre, 20, ALTO - 22, { esc: 2, col: DEGRADADO[a.tema], sombra: true });
  escribe(g, b.nombre, ANCHO - 20, ALTO - 22, { esc: 2, col: DEGRADADO[b.tema], alinea: 'der', sombra: true });
  const e = Math.max(6, 14 - Math.floor(J.faseT / 2));
  escribe(g, ESCENARIOS[J.escenario].nombre, ANCHO / 2, 12, { col: '#ffffff', alinea: 'centro', sombra: true });
  escribe(g, 'VS', ANCHO / 2, 100 - e * 3, { esc: e, col: DEGRADADO.oro, alinea: 'centro', sombra: true });
}

function dibujaFinal(g) {
  dibujaMundo(g);
  const i = J.victorias[0] >= 2 ? 0 : 1, p = J.luch[i].p;
  g.fillStyle = 'rgba(10,8,30,.75)'; g.fillRect(0, 0, ANCHO, ALTO);
  const r = retrato(p, 'grande');
  const b = Math.round(Math.sin(J.frames * 0.08) * 2);
  g.drawImage(r, Math.round(ANCHO / 2 - r.width / 2), 8 + b);
  const tf = `¡${p.nombre} GANA!`;
  escribe(g, tf, ANCHO / 2, 156, { esc: Math.min(4, Math.floor((ANCHO - 20) / anchoTexto(tf, 1))), col: DEGRADADO.oro, alinea: 'centro', sombra: true });
  parte(`«${J.frase}»`, 420).forEach((l, n) => escribe(g, l, ANCHO / 2, 200 + n * 12, { col: '#ffffff', alinea: 'centro' }));
  if (J.recienDesbloqueado) {
    const sec = J.recienDesbloqueado;
    rect(g, 0, 221, ANCHO, 22, '#2a1a08'); rect(g, 0, 221, ANCHO, 2, '#ffd23f'); rect(g, 0, 241, ANCHO, 2, '#ffd23f');
    if (J.frames % 30 < 22) escribe(g, `¡NUEVO LUCHADOR DESBLOQUEADO: ${sec ? sec.nombre : ''}!`, ANCHO / 2, 227, { col: DEGRADADO.oro, alinea: 'centro', sombra: true });
  }
  if (J.faseT > 60 && J.frames % 60 < 40) escribe(g, PULSA() + ' PARA JUGAR OTRA VEZ', ANCHO / 2, 250, { col: '#9be564', alinea: 'centro' });
}

function dibuja() {
  ctx.imageSmoothingEnabled = false;
  switch (J.fase) {
    case 'titulo': dibujaTitulo(ctx); break;
    case 'select': dibujaSeleccion(ctx); break;
    case 'escenario': dibujaEscenario(ctx); break;
    case 'vs': dibujaVS(ctx); break;
    case 'final': dibujaFinal(ctx); break;
    case 'equipo': dibujaEquipo(ctx); break;
    case 'batalla': dibujaBatalla(ctx); break;
    case 'finBatalla': dibujaFinBatalla(ctx); break;
    default: dibujaPelea(ctx);
  }
}

// ---------------------------------------------------------------------
//  Pantalla: ampliar en múltiplos enteros para que los píxeles queden nítidos
// ---------------------------------------------------------------------
function ajustaPantalla() {
  const k = Math.min(innerWidth / ANCHO, innerHeight / ALTO);
  const e = k >= 2 ? Math.floor(k) : k;
  cv.style.width = Math.floor(ANCHO * e) + 'px';
  cv.style.height = Math.floor(ALTO * e) + 'px';
}
addEventListener('resize', ajustaPantalla);
ajustaPantalla();

// ---------------------------------------------------------------------
//  Bucle principal a 60 pasos por segundo
//  Pruebas: ?demo=pelea (CPU contra CPU), ?demo=select, ?demo=vs, &saltar=N adelanta N pasos
// ---------------------------------------------------------------------
const params = new URLSearchParams(location.search);
J.demo = params.get('demo');
J.prueba = params.get('prueba');
J.auto = !!params.get('auto');   // solo para pruebas: el ordenador juega por los dos y pasa las pantallas solo
if (params.get('desbloquear')) Desbloqueo.forzado = true;   // solo para pruebas
if (params.get('j1')) J.sel[0].i = +params.get('j1');
if (params.get('j2')) J.sel[1].i = +params.get('j2');
if (params.get('fondo')) { J.escenario = +params.get('fondo'); Escenario.elige(J.escenario); }
if (J.demo === 'pelea') { empiezaPartida(); if (params.get('lleno')) J.luch.forEach((l, i) => { if (params.get('lleno') !== '2' || i === 0) l.energia = 100; }); }
else if (J.demo === 'select') vaA('select');
else if (J.demo === 'vs') vaA('vs');
else if (J.demo === 'escenario') vaA('escenario');
else if (J.demo === 'batalla') { Batalla.inicia(+(params.get('modo') || 1)); if (params.get('equipo')) J.bat.ladoPeq = +params.get('equipo'); if (J.modo === 1 && !params.get('verEquipo')) vaA('batalla'); }   // solo para pruebas
if (params.get('avance')) Escenario.avance = +params.get('avance');   // solo para pruebas
let errorJuego = null;
addEventListener('error', e => { errorJuego = e.message; });
try { for (let i = 0, n = +params.get('saltar') || 0; i < n; i++) paso(); } catch (e) { errorJuego = e.message; }

let acumulado = 0, anterior = performance.now();
function bucle(ahora) {
  acumulado += Math.min(100, ahora - anterior); anterior = ahora;
  try {
    while (acumulado >= 1000 / 60) { paso(); acumulado -= 1000 / 60; }
    dibuja();
  } catch (e) { errorJuego = e.message + ' @ ' + (e.stack || '').split('\n')[1]; }
  if (errorJuego) { rect(ctx, 0, 0, ANCHO, 14, '#000'); ctx.fillStyle = '#f55'; ctx.font = '8px monospace'; ctx.fillText(errorJuego.slice(0, 120), 2, 10); }
  requestAnimationFrame(bucle);
}
requestAnimationFrame(bucle);
