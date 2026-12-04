'use strict';
// =====================================================================
//  MANDOS Y CONTROLES TÁCTILES
//  No cambian nada del juego: "pulsan" las mismas teclas que el teclado.
//   · Mando 1 = teclas del jugador 1 (WASD, F G H J) · Mando 2 = las del jugador 2 (flechas , . / Mayús)
//   · En el móvil: cruceta a la izquierda y cuatro botones a la derecha (juega el jugador 1)
//  Botones del mando (disposición estándar, tipo Xbox):
//   A = puñetazo (y aceptar) · B = patada (y volver) · X = especial · Y = súper
//   LB = especial · RB / RT = súper · START = pausa / aceptar · SELECT = volver
// =====================================================================

const Mandos = (() => {
  const TECLAS = [
    { izq: 'KeyA', der: 'KeyD', arr: 'KeyW', aba: 'KeyS', pun: 'KeyF', pat: 'KeyG', esp: 'KeyH', sup: 'KeyJ' },
    { izq: 'ArrowLeft', der: 'ArrowRight', arr: 'ArrowUp', aba: 'ArrowDown', pun: 'Comma', pat: 'Period', esp: 'Slash', sup: 'ShiftRight' },
  ];
  const BOTONES = { 0: 'pun', 1: 'pat', 2: 'esp', 3: 'sup', 4: 'esp', 5: 'sup', 6: 'esp', 7: 'sup', 12: 'arr', 13: 'aba', 14: 'izq', 15: 'der' };
  let antes = new Set();
  const tactil = new Set();   // teclas que tienen pulsadas los botones de la pantalla
  const toques = new Set();   // toques desde el último paso (un toque muy rápido no se pierde aunque ya se haya soltado)
  let hayMando = false;

  let alPulsarMando = () => {};
  function leeMandos(v) {
    const pads = window.__androidPads || (navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p && p.connected) : []);
    hayMando = pads.length > 0;
    pads.slice(0, 2).forEach((p, n) => {
      const T = TECLAS[n];
      p.buttons.forEach((b, i) => { if ((b.pressed || b.value > 0.5) && BOTONES[i]) v.add(T[BOTONES[i]]); });
      const [x = 0, y = 0] = p.axes;
      if (x < -0.5) v.add(T.izq); if (x > 0.5) v.add(T.der);
      if (y < -0.6) v.add(T.arr); if (y > 0.6) v.add(T.aba);
      if (p.buttons[9]?.pressed) { v.add('Enter'); v.add('KeyP'); }   // START: aceptar en los menús, pausa en la pelea
      if (p.buttons[8]?.pressed) v.add('Escape');                     // SELECT: volver
      if (p.buttons.some(b => b.pressed) || p.axes.some(a => Math.abs(a) > 0.5)) alPulsarMando();
    });
  }

  // Se llama al principio de cada paso del juego
  function actualiza(teclas, pulsadas) {
    const v = new Set(tactil);
    leeMandos(v);
    for (const c of toques) if (!antes.has(c)) pulsadas.add(c);
    for (const c of v) if (!antes.has(c)) { teclas.add(c); pulsadas.add(c); }
    for (const c of antes) if (!v.has(c)) teclas.delete(c);
    toques.clear();
    antes = v;
  }

  // ------------------------------------------------------------------
  //  Controles táctiles (solo aparecen en pantallas táctiles)
  // ------------------------------------------------------------------
  function montaTactil() {
    const css = document.createElement('style');
    css.textContent = `
      #tactil { position: fixed; inset: 0; pointer-events: none; z-index: 5; font-family: monospace; user-select: none; -webkit-user-select: none; }
      #tactil * { touch-action: none; -webkit-tap-highlight-color: transparent; }
      #cruceta { position: absolute; left: 3vw; bottom: 5vh; width: 38vh; height: 38vh; max-width: 200px; max-height: 200px; border-radius: 50%;
        background: rgba(255,255,255,.08); border: 2px solid rgba(255,255,255,.25); pointer-events: auto; }
      #cruceta .bola { position: absolute; left: 50%; top: 50%; width: 40%; height: 40%; margin: -20% 0 0 -20%; border-radius: 50%;
        background: rgba(255,255,255,.28); border: 2px solid rgba(255,255,255,.5); }
      #botones { position: absolute; right: 3vw; bottom: 5vh; width: 42vh; height: 42vh; max-width: 220px; max-height: 220px; pointer-events: none; }
      #botones button, #arriba button { position: absolute; border-radius: 50%; border: 2px solid rgba(255,255,255,.55); color: #fff; font: bold 11px monospace;
        pointer-events: auto; padding: 0; text-shadow: 0 1px 2px #000; }
      #botones button { width: 38%; height: 38%; }
      #botones button.on, #arriba button.on { filter: brightness(1.8); transform: scale(.92); }
      #arriba { position: absolute; top: 1.5vh; left: 0; right: 0; height: 0; }
      #arriba button { width: 38px; height: 38px; top: 0; background: rgba(0,0,0,.35); font-size: 14px; }
      #girar { position: fixed; inset: 0; display: none; align-items: center; justify-content: center; text-align: center; background: #0c0a14; color: #ffd23f;
        font: bold 22px monospace; z-index: 6; padding: 20px; box-sizing: border-box; line-height: 1.6; }
      @media (orientation: portrait) { #girar { display: flex; } }
    `;
    document.head.appendChild(css);
    const capa = document.createElement('div'); capa.id = 'tactil';
    capa.innerHTML = `
      <div id="cruceta"><div class="bola"></div></div>
      <div id="botones">
        <button data-k="pun" style="left:0;top:31%;background:rgba(76,201,240,.45)">PUÑO</button>
        <button data-k="pat" style="left:31%;bottom:0;background:rgba(155,229,100,.45)">PATADA</button>
        <button data-k="esp" style="left:31%;top:0;background:rgba(255,159,28,.45)">ESPEC.</button>
        <button data-k="sup" style="right:0;top:31%;background:rgba(247,37,133,.5)">SÚPER</button>
      </div>
      <div id="arriba">
        <button data-k="Escape" style="left:2vw">✕</button>
        <button data-k="pausa" style="left:calc(2vw + 48px)">II</button>
        <button data-k="pantalla" style="right:2vw">⛶</button>
      </div>`;
    document.body.appendChild(capa);
    const girar = document.createElement('div'); girar.id = 'girar'; girar.innerHTML = 'GIRA EL MÓVIL<br>PARA JUGAR<br>↻';
    document.body.appendChild(girar);

    const T = TECLAS[0];
    // botones: cada dedo por separado (se pueden pulsar varios a la vez)
    capa.querySelectorAll('button').forEach(b => {
      const k = b.dataset.k;
      const codigo = k === 'pausa' ? 'KeyP' : k === 'Escape' ? 'Escape' : T[k];
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); if (typeof iniciaAudio === 'function') iniciaAudio();
        if (k === 'pantalla') { pantallaCompleta(); return; }
        try { b.setPointerCapture(e.pointerId); } catch (_) {} b.classList.add('on'); tactil.add(codigo); toques.add(codigo);
        if (k === 'pun') { tactil.add('Enter'); toques.add('Enter'); }   // el puñetazo también acepta en los menús
      });
      const suelta = () => { b.classList.remove('on'); tactil.delete(codigo); if (k === 'pun') tactil.delete('Enter'); };
      b.addEventListener('pointerup', suelta); b.addEventListener('pointercancel', suelta); b.addEventListener('lostpointercapture', suelta);
    });
    // cruceta: según hacia dónde se arrastre el dedo desde el centro (vale en diagonal)
    const cr = document.getElementById('cruceta'), bola = cr.querySelector('.bola');
    let dedo = null;
    const mueve = e => {
      const r = cr.getBoundingClientRect(), R = r.width / 2;
      let dx = (e.clientX - r.left - R) / R, dy = (e.clientY - r.top - R) / R;
      const d = Math.hypot(dx, dy); if (d > 1) { dx /= d; dy /= d; }
      bola.style.transform = `translate(${dx * R * 0.55}px, ${dy * R * 0.55}px)`;
      for (const k of ['izq', 'der', 'arr', 'aba']) tactil.delete(T[k]);
      if (d > 0.3) {
        const a = Math.atan2(dy, dx) * 180 / Math.PI;   // 0 = derecha, 90 = abajo
        if (a > -67.5 && a < 67.5) tactil.add(T.der);
        if (a > 112.5 || a < -112.5) tactil.add(T.izq);
        if (a > 22.5 && a < 157.5) tactil.add(T.aba);
        if (a < -22.5 && a > -157.5) tactil.add(T.arr);
      }
    };
    cr.addEventListener('pointerdown', e => { e.preventDefault(); if (typeof iniciaAudio === 'function') iniciaAudio(); dedo = e.pointerId; try { cr.setPointerCapture(dedo); } catch (_) {} mueve(e); });
    cr.addEventListener('pointermove', e => { if (e.pointerId === dedo) mueve(e); });
    const fin = e => { if (e.pointerId !== dedo) return; dedo = null; bola.style.transform = ''; for (const k of ['izq', 'der', 'arr', 'aba']) tactil.delete(T[k]); };
    cr.addEventListener('pointerup', fin); cr.addEventListener('pointercancel', fin); cr.addEventListener('lostpointercapture', fin);
    if (!(document.fullscreenEnabled || document.webkitFullscreenEnabled)) capa.querySelector('[data-k=pantalla]').style.display = 'none';
  }

  function pantallaCompleta() {
    const el = document.documentElement;
    const pide = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!document.fullscreenElement && pide) {
      Promise.resolve(pide.call(el)).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
    } else if (document.exitFullscreen) document.exitFullscreen();
  }

  // ¿Pantalla táctil de verdad? Las teles con Android (Fire TV / Fire Stick, Android TV...) dicen que sí aunque no lo sean,
  // así que en la tele nunca salen los botones de la pantalla. ?tactil los fuerza y ?mando los quita.
  const params = new URLSearchParams(location.search);
  const esTele = /\bAFT|Fire ?TV|Android ?TV|GoogleTV|SMART-?TV|SmartTV|Tizen|Web0S|webOS|BRAVIA|CrKey|AppleTV|HbbTV|NetCast|Viera|Roku/i.test(navigator.userAgent);
  const pareceMovil = matchMedia('(pointer: coarse)').matches && (navigator.maxTouchPoints || 0) > 0;
  let esTactil = !params.has('mando') && (params.has('tactil') || (pareceMovil && !esTele));
  let montado = false;
  function muestraTactil(si) {
    esTactil = si;
    if (si && !montado) { montado = true; montaTactil(); }
    const capa = document.getElementById('tactil'), girar = document.getElementById('girar');
    if (capa) capa.style.display = si ? '' : 'none';
    if (girar) girar.style.visibility = si ? '' : 'hidden';
    if (!si) { tactil.clear(); document.querySelectorAll('#tactil .on').forEach(b => b.classList.remove('on')); }
  }
  if (esTactil) addEventListener('DOMContentLoaded', () => muestraTactil(true));
  // Si se juega con mando o teclado, los botones de la pantalla se esconden; si alguien toca la pantalla, vuelven
  addEventListener('keydown', () => { if (esTactil && !params.has('tactil')) muestraTactil(false); });
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !esTactil && !esTele && !params.has('mando')) muestraTactil(true); }, true);
  alPulsarMando = () => { if (esTactil && !params.has('tactil')) muestraTactil(false); };   // se ha pulsado algo en un mando
  // en el móvil no se mueve ni se hace zoom la página
  addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  // el sonido arranca con el primer toque o botón del mando
  addEventListener('pointerdown', () => { if (typeof iniciaAudio === 'function') iniciaAudio(); });
  addEventListener('gamepadconnected', () => { hayMando = true; });

  return { actualiza, get dedos() { return [...tactil]; }, get tactil() { return esTactil; }, get hayMando() { return hayMando; }, get tele() { return esTele; } };
})();
