'use strict';

const root = document.documentElement;
const themeButton = document.querySelector('.theme');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const preference = 'as-profile-theme';
let activeTransition;

function syncTheme() {
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : systemTheme.matches;
  themeButton.setAttribute('aria-checked', String(dark));
  themeButton.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
}

// Interpolate closed cubic paths with identical topology. Waves drift at
// different speeds, flattening at the end to cover the farthest corner.
function inkFrames(x, y) {
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 8;
  const count = 48;
  const point = (a, b) => a.toFixed(2) + ' ' + b.toFixed(2);
  return Array.from({length: 17}, (_, frame) => {
    const t = frame / 16;
    const amplitude = Math.sin(Math.PI * t) * Math.min(reach * .068, 112);
    const nodes = Array.from({length: count}, (_, i) => {
      const a = i * 2 * Math.PI / count;
      const ripple = .93 * Math.sin(5*a + 3*t) + .57 * Math.cos(8*a - 4*t)
                   + .28 * Math.sin(13*a + 2*t) + .4 * Math.cos(3*a - 2*t);
      const radius = reach * t + amplitude * ripple;
      return [x + Math.cos(a)*radius, y + Math.sin(a)*radius];
    });
    const at = i => nodes[(i + count) % count];
    // Catmull-Rom tangents keep the wave crests smooth at all sizes.
    function handle(i, sign) {
      const [cx, cy] = at(i);
      const [ax, ay] = at(i - 1);
      const [bx, by] = at(i + 1);
      return point(cx + sign*(bx-ax)/6, cy + sign*(by-ay)/6);
    }
    let d = 'M' + point(...at(0));
    for (let i = 0; i < count; i++) {
      d += 'C' + handle(i, 1) + ' ' + handle(i+1, -1) + ' ' + point(...at(i+1));
    }
    return {clipPath: 'path("' + d + 'Z")'};
  });
}

async function switchTheme() {
  if (activeTransition) return;
  const next = themeButton.getAttribute('aria-checked') === 'true' ? 'light' : 'dark';
  function commit() {
    root.dataset.theme = next;
    syncTheme();
    try { localStorage.setItem(preference, next); } catch {}
  }
  if (reduced.matches || !document.startViewTransition ||
      !CSS.supports('clip-path', 'path("M0 0L1 1Z")') ||
      !window.KeyframeEffect || !('pseudoElement' in KeyframeEffect.prototype)) {
    commit();
    return;
  }

  const {left, top, width, height} = themeButton.getBoundingClientRect();
  const frames = inkFrames(left + width/2, top + height/2);
  try {
    themeButton.setAttribute('aria-busy', 'true');
    activeTransition = document.startViewTransition(commit);
    await activeTransition.ready;
    if (reduced.matches) {
      activeTransition.skipTransition();
    } else {
      root.animate(frames, {
        duration: 900, easing: 'cubic-bezier(.32,.06,.28,1)',
        pseudoElement: '::view-transition-new(root)'
      });
    }
  } catch {
    // Skipped captures still invoke the DOM update callback.
    if (activeTransition) activeTransition.skipTransition();
    else commit();
  } finally {
    await activeTransition?.finished.catch(() => {});
    activeTransition = null;
    themeButton.removeAttribute('aria-busy');
  }
}

themeButton.addEventListener('click', switchTheme);
reduced.addEventListener('change', () => activeTransition?.skipTransition());
window.addEventListener('resize', () => activeTransition?.skipTransition());

systemTheme.addEventListener('change', syncTheme);
window.addEventListener('storage', event => {
  if (event.key && event.key !== preference) return;
  if (['light', 'dark'].includes(event.newValue)) root.dataset.theme = event.newValue;
  else delete root.dataset.theme;
  syncTheme();
});
syncTheme();
themeButton.hidden = false;

function enableKeyboard(board) {
  const play = document.querySelector('.play');
  const icon = play.querySelector('path');
  const triangle = icon.getAttribute('d');
  const caption = play.querySelector('span');
  const name = document.querySelector('h1').textContent;
  const ns = 'http://www.w3.org/2000/svg';
  const byName = new Map();
  let lastKey;
  let timer;
  let playing = false;
  let demoTimer;

  Hairline.keyboard(board, {
    label: 'Mechanical keyboard. Type here to press a key.',
    intensity: 0.2,
    onRead(key) {
      lastKey?.classList.remove('pressed');
      lastKey = byName.get(key)?.group;
      lastKey?.classList.add('pressed');
    }
  });

  // Hairline 0.5.1 draws the case first, then five staggered rows.
  // Keep the engine in charge of the shape, hit testing and spring motion.
  const rows = [
    ['esc', ...'1234567890-=', 'bksp'],
    ['tab', ...'qwertyuiop[]', '\\'],
    ['caps', ..."asdfghjkl;'", 'enter'],
    ['shift l', ...'zxcvbnm,./', 'shift r'],
    ['ctrl l', 'super', 'alt l', 'space', 'alt r', 'fn', 'ctrl r']
  ];
  const groups = [...board.querySelectorAll('svg > g > g')].slice(1);
  const keys = rows.flat();
  if (groups.length !== keys.length) return;
  const faces = new Map();

  function add(group, tag, label) {
    const node = document.createElementNS(ns, tag);
    node.setAttribute('class', label);
    group.append(node);
    return node;
  }

  // Each crease traces the front half of a keycap. Mirror it around its
  // midpoint to complete the top, then place the legend in the same plane.
  function draw(crease) {
    const { top, side, text, foot } = faces.get(crease);
    const line = crease.getAttribute('d');
    if (!line) return;
    const points = line.slice(1).split('L').map(pair => pair.split(' ').map(Number));
    const [right, y] = points[0];
    const [left, yLeft] = points.at(-1);
    const cx = (right + left) / 2;
    const back = points.slice(1).map(([x, yy]) => (2*cx-x) + ' ' + (y+yLeft-yy));
    top.setAttribute('d', line + 'L' + back.join('L') + 'Z');
    const [x, bottom] = points.reduce((low, point) => point[1] > low[1] ? point : low);
    side.setAttribute('d', 'M' + x + ' ' + bottom + 'L' + right + ' ' + y +
      'L' + (foot.x + foot.width) + ' ' + (foot.y + foot.height - 5.5) +
      'L' + (x + 1) + ' ' + (foot.y + foot.height - .5) + 'Z');
    text.setAttribute('transform', 'matrix(.94 .47 -.82 .5 ' + cx + ' ' + ((y + yLeft) / 2 + 1.1) + ')');
  }

  // Update only moving keys and avoid layout reads during animation.
  const observer = new MutationObserver(changes => {
    for (const {target} of changes) draw(target);
  });
  // Read all resting bounds before appending caps to avoid layout thrashing.
  const feet = groups.map(group => group.firstElementChild.getBBox());
  groups.forEach((group, i) => {
    const key = keys[i];
    const crease = group.children[1];
    const foot = feet[i];
    const id = key.length === 1 ? 'key ' + key : key;
    byName.set(id, {group, x: foot.x + foot.width / 2, y: foot.y + 4 + (foot.width-22) / 4 - (key === 'enter' ? 6 : 0)});
    if (['esc', 'a', 's', 'enter'].includes(key)) group.classList.add('special');
    const side = add(group, 'path', 'key-side');
    const top = add(group, 'path', 'key-top');
    const text = add(group, 'text', 'legend');
    text.setAttribute('text-anchor', 'middle');
    text.textContent = key.length === 1 ? key.toUpperCase() : '';
    faces.set(crease, {top, side, text, foot});
    draw(crease);
    observer.observe(crease, {attributes: true, attributeFilter: ['d']});
  });

  function release() {
    board.dispatchEvent(new PointerEvent('pointerleave', {pointerType:'mouse'}));
  }
  function press(key) {
    const target = byName.get(key);
    if (!target) return;
    const bounds = board.getBoundingClientRect();
    board.dispatchEvent(new PointerEvent('pointermove', {
      pointerType: 'mouse',
      clientX: bounds.left + target.x * bounds.width / 400,
      clientY: bounds.top + target.y * bounds.height / 320
    }));
  }
  function stop() {
    if (demoTimer) {
      clearTimeout(demoTimer);
      demoTimer = null;
      release();
    }
    if (!playing) return;
    playing = false;
    clearTimeout(timer);
    play.classList.remove('playing');
    play.setAttribute('aria-label', 'Play my name on the keyboard');
    caption.textContent = 'Play my name';
    icon.setAttribute('d', triangle);
    release();
  }
  function start() {
    stop();
    playing = true;
    play.classList.add('playing');
    play.setAttribute('aria-label', 'Stop playing my name');
    icon.setAttribute('d', 'M5 5H19V19H5Z');
    let index = 0;
    function next() {
      if (reduced.matches) index = name.length;
      const letter = name[index++];
      if (letter) {
        caption.textContent = name.slice(0, index);
        press(letter === ' ' ? 'space' : 'key ' + letter.toLowerCase());
        timer = setTimeout(next, 185);
      } else {
        caption.textContent = name;
        press('enter');
        timer = setTimeout(stop, 1100);
      }
    }
    next();
  }

  play.addEventListener('click', () => playing ? stop() : start());
  play.addEventListener('keydown', event => { if (event.key === 'Escape') stop(); });
  reduced.addEventListener('change', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  board.addEventListener('pointerenter', stop);
  board.addEventListener('pointerdown', stop, true);
  board.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const k = event.key.toLowerCase();
    const id = k === ' ' ? 'space' : k === 'escape' ? 'esc' : k.length === 1 ? 'key ' + k : k;
    if (!byName.has(id) || k === 'tab') return;
    event.preventDefault();
    stop();
    press(id);
  });
  board.addEventListener('keyup', release);
  board.addEventListener('blur', release);
  board.tabIndex = 0;
  document.querySelector('figcaption').hidden = false;
  return {
    stop,
    preview(key, on) {
      if (on) board.querySelector('.preview')?.classList.remove('preview');
      byName.get('key ' + key)?.group.classList.toggle('preview', on);
    },
    type(sample) {
      stop();
      if (reduced.matches) return;
      let index = 0;
      function typeNext() {
        const letter = sample[index++];
        press(letter ? 'key ' + letter : 'enter');
        demoTimer = setTimeout(letter ? typeNext : stop, 150);
      }
      typeNext();
    }
  };
}

const keyboard = enableKeyboard(document.querySelector('#board'));

// Scripted examples stay local. Each row pairs a keyboard cue with an
// input, its result and an action that changes the example.
const examples = {
  python: [
    ['sort', 'sorted([4, 1, 3])', '[1, 3, 4]', 'Reverse order'],
    ['reverse', 'sorted([4, 1, 3], reverse=True)', '[4, 3, 1]', 'Sort ascending']
  ],
  fastapi: [
    ['get', 'GET /tasks/7', '200 OK, task “Review draft”', 'Try a text ID'],
    ['id', 'GET /tasks/seven', '422, task ID must be an integer', 'Use a numeric ID']
  ],
  api: [
    ['post', 'POST /tickets without a token', '401 Unauthorized', 'Add token and retry'],
    ['token', 'POST /tickets with a token', '201 Created, ticket saved', 'Remove token']
  ],
  rag: [
    ['find', '“How long do I have to return it?”', 'No policy found in the prompt', 'Retrieve store policy'],
    ['docs', 'Returns guide, section 2', '“You have 30 days from delivery.”', 'Remove source']
  ],
  prompt: [
    ['text', 'Extract the city from “Meet me in Pune.”', 'The city is Pune.', 'Request JSON'],
    ['json', 'Extract the city as JSON from “Meet me in Pune.”', '{ "city": "Pune" }', 'Use a plain prompt']
  ],
  workflow: [
    ['mail', 'New invoice received by email', 'Waiting for approval', 'Approve invoice'],
    ['send', 'Invoice approved', 'Saved to ledger and notified finance', 'Receive another invoice']
  ],
  llms: [
    ['next', 'Predict the next token in “The sun”', '“rises” or “sets”', 'Add morning context'],
    ['dawn', '“Every morning, the sun”', 'Likely next token is “rises”', 'Remove context']
  ]
};

const panel = document.querySelector('.simulation');
const step = panel.querySelector('.step');
const figure = document.querySelector('.illustration');
const playName = figure.querySelector('.play');
let selected;
let variant = 0;

function showExample() {
  const [cue, input, result, action] = examples[selected.dataset.skill][variant];
  panel.querySelector('.request').textContent = input;
  panel.querySelector('.response').textContent = result;
  step.querySelector('span').textContent = action;
  keyboard.type(cue);
}

function dismiss() {
  if (!selected) return;
  keyboard.stop();
  selected.setAttribute('aria-expanded', 'false');
  panel.hidden = true;
  playName.hidden = false;
  figure.classList.remove('has-demo');
  selected.focus({preventScroll: true});
  selected.scrollIntoView({block:'nearest'});
  selected = null;
}

for (const button of document.querySelectorAll('.skill')) {
  const letter = button.textContent.trim()[0].toLowerCase();
  button.disabled = false;
  button.setAttribute('aria-controls', panel.id);
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-description', 'Toggle a simulated example');
  button.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') keyboard.preview(letter, true);
  });
  button.addEventListener('pointerleave', () => keyboard.preview(letter, false));
  button.addEventListener('focus', () => keyboard.preview(letter, true));
  button.addEventListener('blur', () => keyboard.preview(letter, false));
  button.addEventListener('click', event => {
    if (button === selected) return dismiss();
    selected?.setAttribute('aria-expanded', 'false');
    selected = button;
    selected.setAttribute('aria-expanded', 'true');
    variant = 0;
    panel.querySelector('#demo-title').textContent = selected.textContent.trim() + ' simulation';
    playName.hidden = true;
    panel.hidden = false;
    figure.classList.add('has-demo');
    showExample();
    if (event.detail === 0) step.focus({preventScroll: true});
    panel.scrollIntoView({block:'nearest'});
  });
}
step.addEventListener('click', () => {
  variant = 1 - variant;
  showExample();
  panel.scrollIntoView({block: 'nearest'});
});
panel.querySelector('.close').addEventListener('click', dismiss);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && selected) dismiss();
});
