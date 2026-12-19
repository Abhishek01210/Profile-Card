'use strict';

// All offsets use the document animation clock, in milliseconds. No frame loop.
(() => {
  const html = document.documentElement;
  if (html.dataset.intro !== 'pending') return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = selector => document.querySelector(selector);
  const traces = $('.traces');
  const tracks = [];
  const events = new AbortController();
  const scope = {capture: true, passive: true, signal: events.signal};
  const duration = 2940;
  const settle = 'cubic-bezier(.19,.75,.24,1)';
  let watchdog;

  function finish() {
    if (events.signal.aborted) return;
    events.abort();
    clearTimeout(watchdog);
    delete html.dataset.intro;
    for (const track of tracks) track.cancel();
    traces.replaceChildren();
  }

  function animate(element, frames, delay, length, easing = 'linear') {
    const animation = element.animate(frames, {delay, duration: length, easing, fill: 'both'});
    tracks.push(animation);
    return animation;
  }

  function fade(element, start, length) {
    animate(element, [{opacity: 0}, {opacity: 1}], start, length);
  }

  function terminal() {
    const lines = $('.console').children;
    let at = 0;
    for (let i = 0; i < lines.length; i++) {
      const [command, cursor] = lines[i].children;
      // Keep the prompt visible and expose one fixed-width cell per step.
      const count = command.textContent.length - 2;
      const typing = count * 10;
      const steps = 'steps(' + count + ', end)';
      if (i) fade(lines[i], at - 1, 1);
      animate(command, [
        {clipPath: 'inset(0 ' + count + 'ch 0 0)'}, {clipPath: 'inset(0 0ch 0 0)'}
      ], at, typing, steps);
      animate(cursor, [
        {transform: 'translateX(-' + count + 'ch)'}, {transform: 'translateX(0ch)'}
      ], at, typing, steps);
      const last = i === lines.length - 1;
      const pause = i === 0 ? 46 : 54;
      if (last) {
        animate(cursor, [{opacity: 1}, {opacity: 0}, {opacity: 1}], at + typing, 100, 'steps(2, end)');
      } else {
        animate(cursor, [{opacity: 1}, {opacity: 0}], at + typing, 16, 'step-end');
      }
      at += typing + pause;
    }
    animate($('.console'), [
      {opacity: 1, transform: 'translateY(-50%)'},
      {opacity: 0, transform: 'translateY(calc(-50% - 16px))'}
    ], 845, 155, settle);
    // As soon as the controls appear, a click can both finish and activate them.
    animate($('.intro'), [{pointerEvents:'auto'}, {pointerEvents:'none'}], 2190, 1);
    animate($('.skip'), [{opacity: 1}, {opacity: 0}], 2010, 210);
  }

  // Reuse only the visible contours. Each temporary trace has a normalized
  // length so the long space bar draws at the same pace as a letter key.
  function trace(d, start, length, liftOff, x, y) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    path.setAttribute('pathLength', '1');
    path.setAttribute('stroke-dasharray', '1 1');
    path.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
    traces.append(path);
    // Stop drawing before the part moves. Fade each guide as its real
    // counterpart takes its place, keeping a single outline at the seam.
    animate(path, [
      {strokeDashoffset: 1, opacity: 0},
      {opacity: 1, offset: 65 / (liftOff + 105 - start)},
      {strokeDashoffset: 0, offset: length / (liftOff + 105 - start)},
      {opacity: 1, offset: (liftOff - start) / (liftOff + 105 - start)},
      {strokeDashoffset: 0, opacity: 0}
    ], start, liftOff + 105 - start);
  }

  function assemble() {
    const [base, ...keys] = document.querySelectorAll('#board svg > g > g');
    const seats = keys.map(group => group.querySelector('.key-top').getBBox());
    const drawing = $('.drawing').getBoundingClientRect();
    const card = $('.profile').getBoundingClientRect();
    const mobile = innerWidth < 760;
    const zoom = mobile ? 1 : Math.min(1.42, card.height * .99 / drawing.height);
    const x = card.left + card.width / 2 - (drawing.left + drawing.width / 2);
    const y = Math.min(card.top + card.height / 2, innerHeight * .51)
      - (drawing.top + drawing.height / 2);
    const centered = 'translate(' + x + 'px,' + y + 'px) scale(' + zoom + ')';
    animate($('.illustration'), [
      {transform: centered}, {transform: 'translate(0px,0px) scale(1)'}
    ], mobile ? 1930 : 1740, mobile ? 620 : 740, 'cubic-bezier(.58,0,.18,1)');
    fade($('.illustration'), 590, 380);
    animate($('.grid-paper'), [
      {opacity: 0}, {opacity: 1, offset: .3}, {opacity: 1, offset: .65}, {opacity: 0}
    ], 450, 1610);
    animate($('.construction'), [
      {opacity: 0}, {opacity: .92, offset: .35}, {opacity: .92, offset: .68}, {opacity: 0}
    ], 720, 1120);
    fade($('.guides'), 720, 380);
    animate($('.shade'), [{opacity: 0}, {opacity: .68}], 1310, 480);

    const cable = $('#cable').getAttribute('d');
    trace(cable, 812, 458, 1340, 22, -11);
    trace(base.querySelector('.sil').getAttribute('d'), 790, 448, 1280, 0, 22);
    trace(base.querySelector('.nf').getAttribute('d'), 913, 350, 1280, 0, 22);
    animate(base, [
      {opacity: 0, transform: 'translateY(22px)'},
      {opacity: 1, offset: .4},
      {opacity: 1, transform: 'translateY(0px)'}
    ], 1280, 360, settle);

    keys.forEach((group, i) => {
      const seat = seats[i];
      const cx = seat.x + seat.width / 2;
      const cy = seat.y + seat.height / 2;
      const lift = 53 + (cy - cx / 2) * .13;
      const order = (cx - 65) / 270;
      const contour = group.querySelector('.sil').getAttribute('d');
      const cap = group.querySelector('.key-top');
      trace(contour + cap.getAttribute('d'), 878 + 191 * order, 246, 1360 + 270 * order, 0, -lift);
      animate(group, [
        {opacity: 0, transform: 'translateY(-' + lift + 'px)'},
        {opacity: 1, offset: .28},
        {opacity: 1, transform: 'translateY(0px)'}
      ], 1360 + 270 * order, 364, 'cubic-bezier(.38,.02,.14,1)');

      // Power propagates out from the connector, across successive key rows.
      const distance = Math.hypot(cx - 186, cy - 120);
      animate(cap, [
        {offset: 0}, {fill: 'var(--color-wave)', offset: .26},
        {fill: 'var(--color-accent)', offset: .46}, {offset: 1}
      ], 2120 + distance * 2.55, 242);
    });
    animate($('.wire'), [
      {opacity: 0, transform: 'translate(22px,-11px)'},
      {opacity: 1, offset: .45},
      {opacity: 1, transform: 'translate(0px,0px)'}
    ], 1340, 466, 'cubic-bezier(.44,.05,.15,1)');
    fade($('.insulation'), 1540, 500);
    fade($('.glint'), 1540, 500);
    animate($('.pulse'), [
      {strokeDashoffset: mobile ? -245 : -321, opacity: 0}, {opacity: 1, offset: .12},
      {opacity: 1, offset: .95}, {strokeDashoffset: 32, opacity: 0}
    ], 1780, 410, 'cubic-bezier(.34,0,.65,1)');
  }

  function identity() {
    const reveal = [{opacity: 0, transform: 'translateY(7px)'}, {opacity: 1, transform: 'translateY(0px)'}];
    fade($('.mark'), 2180, 320);
    fade($('.theme'), 2320, 340);
    const parts = document.querySelectorAll('.details > *');
    parts.forEach((part, i) => animate(part, reveal, 2220 + i*80, 400, settle));
    return animate($('figcaption'), reveal, 2540, duration - 2540, settle);
  }

  try {
    if (motion.matches || !$('#board .key-top') || document.hidden) return finish();
    for (const event of ['touchmove', 'keydown', 'click', 'wheel', 'pagehide', 'resize']) {
      window.addEventListener(event, finish, scope);
    }
    document.addEventListener('visibilitychange', finish, scope);
    motion.addEventListener('change', finish, scope);
    watchdog = setTimeout(finish, duration + 600);
    html.dataset.intro = 'primed';
    terminal();
    assemble();
    const last = identity();
    // Let the empty prompt paint before the first keystroke on a cold load.
    tracks.forEach(track => track.pause());
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (events.signal.aborted) return;
      html.dataset.intro = 'running';
      const start = performance.now();
      tracks.forEach(track => { track.startTime = start; });
    }));
    last.finished.then(finish, finish);
  } catch (error) {
    finish();
    console.warn('Profile entrance skipped', error);
  }
})();
