'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright-core');

const site = path.resolve(__dirname, '..');
const viewports = [
  [320,568], [360,800], [375,667], [390,844], [430,932], [600,900],
  [759,960], [760,960], [768,1024], [820,1180], [900,640], [901,768],
  [1024,768], [1280,800], [1440,900], [1920,1080]
];
const mime = {
  html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript',
  woff2: 'font/woff2', svg: 'image/svg+xml', vcf: 'text/vcard'
};

const server = http.createServer((req, res) => {
  const name = req.url.slice(1);
  const file = path.join(site, name);
  if (!/^(assets\/)?[\w-]+\.(html|css|js|woff2|svg|vcf)$/.test(name) || !fs.existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader('Content-Type', mime[path.extname(file).slice(1)]);
  fs.createReadStream(file).pipe(res);
});

const demos = [
  ['python', 'Python', '[1, 3, 4]', '[4, 3, 1]'],
  ['fastapi', 'FastAPI', '200 OK', '422'],
  ['api', 'API Integration', '401 Unauthorized', '201 Created'],
  ['rag', 'RAG', 'No policy', '30 days'],
  ['prompt', 'Prompt Engineering', 'The city is Pune', '"city": "Pune"'],
  ['workflow', 'Workflow Automation', 'Waiting for approval', 'notified finance'],
  ['llms', 'LLMs', '“rises” or “sets”', 'Likely next token']
];

async function checkLiquid(page, expected) {
  const selector = '::view-transition-new(root)';
  await page.waitForFunction(pseudo => document.getAnimations().some(a =>
    a.effect.pseudoElement === pseudo), selector);
  const mask = await page.evaluate(pseudo => {
    const button = document.querySelector('.theme');
    const bounds = button.getBoundingClientRect();
    const x = bounds.left + bounds.width / 2;
    const y = bounds.top + bounds.height / 2;
    const [animation] = document.getAnimations().filter(a => a.effect.pseudoElement === pseudo);
    const frames = animation.effect.getKeyframes();
    const radii = frame => {
      const coords = frame.clipPath.match(/-?\d+(?:\.\d+)?/g).map(Number);
      const distances = [];
      // Cubic endpoints follow the initial move and each pair of handles.
      for (let i = 0; i < coords.length; i += 6) {
        distances.push(Math.hypot(coords[i]-x, coords[i+1]-y));
      }
      return distances;
    };
    const mid = radii(frames[Math.floor(frames.length/2)]);
    for (let i = 0; i < 5; i++) button.click();
    return {
      duration: animation.effect.getTiming().duration,
      origin: Math.max(...radii(frames[0])),
      variation: Math.max(...mid) - Math.min(...mid),
      end: Math.min(...radii(frames.at(-1))),
      reach: Math.hypot(Math.max(x,innerWidth-x), Math.max(y,innerHeight-y)),
      count: document.getAnimations().filter(a => a.effect.pseudoElement === pseudo).length
    };
  }, selector);
  assert.equal(mask.duration, 900);
  assert.ok(mask.origin < .1, 'Mask starts at switch center');
  assert.ok(mask.variation > mask.reach * .1, 'Wavy midpoint');
  assert.ok(mask.end > mask.reach, 'Covers all corners');
  assert.equal(mask.count, 1);
  await page.waitForSelector('.theme:not([aria-busy])');
  assert.equal(await page.locator('html').getAttribute('data-theme'), expected);
}

async function checkDemos(page, mobile) {
  const panel = page.locator('#simulation');
  const result = panel.locator('.response');
  const action = panel.locator('.step');
  const activate = async el => mobile ? el.tap() : el.click();
  for (const [id, label, first, second] of demos) {
    const button = page.locator('[data-skill="' + id + '"]');
    if (!mobile) {
      await button.hover();
      assert.equal(await page.locator('.diagram .preview').count(),1);
    }
    await activate(button);
    assert.equal(await button.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.locator('.skill[aria-expanded="true"]').count(), 1);
    assert.equal(await panel.locator('strong').innerText(), label + ' simulation');
    assert.ok((await result.innerText()).includes(first));
    assert.ok(await page.locator('.diagram .pressed').count(), 'Keyboard cue for ' + id);
    await activate(action);
    assert.ok((await result.innerText()).includes(second));
    const clear = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      return rect('#simulation').top >= rect('.shade').bottom &&
        rect('.step').bottom <= innerHeight + 1 &&
        rect('.step').right < rect('main').right;
    });
    assert.ok(clear, 'Demo clearance for ' + id);
    await activate(action);
    assert.ok((await result.innerText()).includes(first));
    await activate(panel.locator('.close'));
    assert.equal(await button.getAttribute('aria-expanded'), 'false');
    assert.equal(await button.evaluate(el => el === document.activeElement), true);
    assert.ok(await page.locator('.play').isVisible());
  }
  await activate(page.locator('[data-skill=python]'));
  await activate(page.locator('[data-skill=rag]'));
  assert.equal(await page.locator('.skill[aria-expanded=true]').count(), 1);
  await activate(page.locator('[data-skill=rag]'));
  assert.ok(await panel.isHidden());
}

async function audit(page, label) {
  const issues = await page.evaluate(async () => {
    const result = await axe.run(document, {
      runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']}
    });
    return result.violations.map(v => [v.id, v.nodes.map(n => n.target)]);
  });
  assert.deepEqual(issues, [], label);
}

async function checkLayout(page) {
  await page.addScriptTag({path: require.resolve('axe-core/axe.min.js')});
  // Measure settled layout. Subpixel translations can round the painted bounds.
  await page.locator('.details').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({colorScheme, reducedMotion: 'no-preference'});
    await page.waitForFunction(dark => document.querySelector('.theme').ariaChecked === String(dark),
      colorScheme === 'dark');
    for (const [width, height] of viewports) {
      const label = colorScheme + ' ' + width + 'x' + height;
      await page.setViewportSize({width, height});
      const failures = await page.evaluate(async () => {
        await document.fonts.ready;
        const element = selector => document.querySelector(selector);
        const rect = selector => element(selector).getBoundingClientRect();
        const lines = selector => rect(selector).height / parseFloat(getComputedStyle(element(selector)).lineHeight);
        const findings = [];
        if (document.documentElement.scrollWidth > innerWidth || rect('main').width > innerWidth ||
            rect('.download').right > rect('main').right) findings.push('horizontal overflow');
        if (lines('h1') > 1.1) findings.push('name wrap');
        const rows = {};
        for (const button of document.querySelectorAll('.skill')) {
          const {top, right} = button.getBoundingClientRect();
          const icon = button.querySelector('svg').getBoundingClientRect();
          const style = getComputedStyle(button);
          const rule = getComputedStyle(button.parentElement, '::before');
          const divider = rule.content !== 'none' && rule.display !== 'none';
          if (!icon.width || divider !== Boolean(rows[top]) || style.boxShadow !== 'none' ||
              style.borderWidth !== '0px' || style.backgroundColor !== 'rgba(0, 0, 0, 0)') {
            findings.push('skill appearance or divider at ' + button.textContent);
          }
          rows[top] = (rows[top] || 0) + 1;
          if (button.offsetHeight < 44 || right > rect('main').right) {
            findings.push([button.textContent, button.offsetHeight, right, rect('main').right]);
          }
        }
        if (!['4,3','3,2,2'].includes(Object.values(rows).join())) findings.push('skill rows');
        if (rect('h1').top < rect('header').bottom) findings.push('header collision');
        if (rect('.play').top < rect('.shade').bottom) findings.push('keyboard collision');
        if (rect('.download').bottom > innerHeight) findings.push('action below fold');
        if (!document.fonts.check('500 20px "Host Grotesk"')) findings.push('font missing');
        return findings;
      });
      assert.deepEqual(failures, [], label);
      if ([390, 768, 1440].includes(width)) {
        await audit(page, label);
        await page.locator('[data-skill=prompt]').click();
        await page.locator('.step').click();
        await page.locator('.drawing').evaluate(el => Promise.all(
          el.getAnimations().map(animation => animation.finished.catch(() => {}))
        ));
        await audit(page, label + ' open');
        assert.ok(await page.evaluate(() => {
          const rect = selector => document.querySelector(selector).getBoundingClientRect();
          return rect('#simulation').top >= rect('.shade').bottom;
        }), label + ' demo clearance');
        await page.locator('.close').click();
      }
    }
  }
}

async function checkSweep(page) {
  const skill = page.locator('[data-skill=workflow]');
  const positions = () => page.locator('.skills li').evaluateAll(items =>
    items.map(item => item.getBoundingClientRect().toJSON()));
  const inspect = time => skill.evaluate((button, time) => {
    const animations = button.getAnimations({subtree:true});
    for (const animation of animations) {
      if (time === null) animation.finish();
      else {
        animation.pause();
        animation.currentTime = time;
      }
    }
    const text = button.querySelector('.skill-label');
    const fill = getComputedStyle(text).backgroundImage.match(/[\d.]+%/g).map(parseFloat);
    const inset = getComputedStyle(text, '::after').clipPath.match(/[\d.]+%/);
    const scale = new DOMMatrix(getComputedStyle(text.parentElement).transform).a;
    return {fill, scale, line: inset ? 100 - parseFloat(inset[0]) : 100};
  }, time);
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({colorScheme});
    await page.mouse.move(0, 0);
    const before = await positions();
    await skill.hover();
    const forward = await inspect(125);
    assert.ok(forward.fill[0] > 0 && forward.fill[0] < 100);
    assert.ok(forward.fill.every(stop => Math.abs(stop - forward.line) < .01));
    const end = await inspect(null);
    assert.equal(end.scale, 1.15);
    assert.equal(end.fill[0], 100);
    assert.deepEqual(await positions(), before);
    await page.mouse.move(0, 0);
    const reverse = await inspect(125);
    assert.ok(reverse.line > 0 && reverse.line < 100);
    assert.ok(reverse.fill.every(stop => Math.abs(stop - reverse.line) < .01));
    assert.equal((await inspect(null)).scale, 1);
    assert.deepEqual(await positions(), before);
  }
}

async function checkEntrance(page) {
  await page.waitForSelector('html[data-intro="running"]');
  assert.deepEqual(await page.locator('.console span').allTextContents(), [
    '> Initializing system...', '> Loading engineer.profile...', '> Generating blueprint...'
  ]);
  const frames = await page.evaluate(async () => {
    await document.fonts.ready;
    const tracks = document.getAnimations().filter(a => a.effect.getTiming().fill === 'both');
    const end = Math.max(...tracks.map(a => a.effect.getComputedTiming().endTime));
    const style = selector => getComputedStyle(document.querySelector(selector));
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const keycaps = [...document.querySelectorAll('#board .key-top')];
    const groups = keycaps.map(key => key.parentElement);
    const active = selector => Number(style(selector).opacity);
    const y = group => new DOMMatrix(getComputedStyle(group).transform).m42;
    function seek(time) {
      for (const track of tracks) track.currentTime = time;
    }
    for (const track of tracks) track.pause();
    const cardHeight = rect('main').height;
    const lines = [...document.querySelectorAll('.console div')];
    function typed(time, expected) {
      seek(time);
      return lines.every((line, i) => {
        if (!expected[i]) return getComputedStyle(line).opacity === '0';
        const [text, cursor] = line.children;
        const box = text.getBoundingClientRect();
        const cell = box.width / text.textContent.length;
        const edge = cursor.getBoundingClientRect().x;
        const clipped = parseFloat(getComputedStyle(text).clipPath.split(' ')[1]) || 0;
        return Math.abs(edge - box.left - expected[i] * cell) < 1 &&
          Math.abs(box.right - clipped - edge) < 1;
      });
    }
    // Count the two-character prompt along with each visible command.
    const typing = typed(5, [2]) && typed(95, [11]) && typed(105, [12]) &&
      typed(245, [24]) && typed(361, [24,11]) && typed(570, [24,29]) &&
      typed(675, [24,29,10]) && typed(825, [24,29,25]);
    seek(610);
    const terminal = active('.console') === 1 && active('h1') === 0 && active('.illustration') < .2;
    seek(825);
    const cursor = active('.console div:last-child i');
    seek(880);
    const blink = cursor !== active('.console div:last-child i');
    seek(1080);
    const remaining = parseFloat(style('.traces path:nth-child(2)').strokeDashoffset);
    seek(1260);
    const blueprint = document.querySelectorAll('.traces path').length === keycaps.length + 3 &&
      active('.construction') > .7 && active('.grid-paper') > .8 &&
      remaining > parseFloat(style('.traces path:nth-child(2)').strokeDashoffset);
    const keyboard = rect('.traces');
    const onScreen = keyboard.y >= 0 && keyboard.bottom < innerHeight;
    seek(1550);
    const offsets = groups.map(y);
    const assembly = Math.max(...offsets) - Math.min(...offsets) > 20;
    seek(1920);
    const start = parseFloat(style('.pulse').strokeDashoffset);
    seek(2040);
    const pulse = active('.pulse') > .8 && parseFloat(style('.pulse').strokeDashoffset) > start;
    const seated = groups.every(group => Math.abs(y(group)) < .01);
    seek(2320);
    const fronts = new Set(keycaps.map(key => getComputedStyle(key).fill));
    const power = fronts.size > 4 && active('h1') > 0 && active('.download') === 0;
    seek(2900);
    const revealed = ['.mark', '.theme', 'h1', '.details p', '.bio', '.skills', '.download', 'figcaption']
      .every(selector => active(selector) > .98);
    return {end, typing, terminal, blink, blueprint, onScreen, assembly, seated, pulse, power, revealed,
      stable: rect('main').height === cardHeight};
  });
  assert.equal(frames.end, 2940);
  for (const [name, passed] of Object.entries(frames)) assert.ok(passed, name);
  await page.keyboard.press('Escape');
  await checkReady(page);
}

async function checkReady(page) {
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-intro'));
  assert.ok(await page.locator('.intro').isHidden());
  assert.equal(await page.locator('.traces path').count(), 0);
  assert.equal(await page.locator('.diagram .key-top').count(), 60);
  assert.equal(await page.locator('.download').evaluate(el => getComputedStyle(el).opacity), '1');
}

async function run(channel, url) {
  const browser = await chromium.launch({channel});
  const errors = [];
  async function open(options = {}) {
    const page = await browser.newPage({colorScheme: 'light', ...options});
    page.setDefaultTimeout(6000);
    page.on('console', msg => {
      if (['warning', 'error'].includes(msg.type())) errors.push(msg.text());
    });
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(url);
    return page;
  }
  try {
    console.log(channel, browser.version());
    const page = await open({hasTouch: true});
    const theme = page.locator('.theme');
    const play = page.locator('.play');
    const key = k => page.keyboard.press(k);
    const tab = async selector => {
      await key('Tab');
      assert.equal(await page.locator(selector + ':focus-visible').count(), 1, 'Tab to ' + selector);
    };
    const currentKey = () => page.evaluate(() =>
      Array.from(document.querySelectorAll('#board svg > g > g')).findIndex(k => k.classList.contains('pressed')));

    assert.equal(await theme.getAttribute('aria-checked'), 'false');
    assert.equal(await page.locator('.bio').innerText(), 'Building AI agents and intelligent automation workflows.');
    assert.equal(await page.locator('.skill').count(), 7);
    await checkEntrance(page);
    await page.reload();
    await page.waitForSelector('html[data-intro="running"]');
    await checkReady(page);
    await page.emulateMedia({colorScheme: 'dark'});
    await page.waitForSelector('.theme[aria-checked="true"]');
    await tab('.theme');
    await key('Space');
    await checkLiquid(page, 'light');
    await checkReady(page);
    await page.reload();
    assert.equal(await theme.getAttribute('aria-checked'), 'false');
    await page.locator('.skip').tap();
    await checkReady(page);
    await theme.tap();
    await checkLiquid(page, 'dark');
    await page.emulateMedia({colorScheme: 'light'});
    await page.reload();
    assert.equal(await theme.getAttribute('aria-checked'), 'true');

    await tab('.theme');
    await checkReady(page);
    for (const [id] of demos) {
      const selector = '[data-skill="' + id + '"]';
      await tab(selector);
      assert.ok(await page.locator('.diagram .preview').count());
      await key('Enter');
      assert.ok(await page.locator('.step:focus-visible').count());
      await key('Escape');
      assert.ok(await page.locator(selector + ':focus-visible').count());
    }
    await tab('.download');
    const [download] = await Promise.all([page.waitForEvent('download'), key('Enter')]);
    assert.equal(download.suggestedFilename(), 'Abhishek-Singh.vcf');
    const card = fs.readFileSync(await download.path(), 'utf8');
    assert.equal(card, fs.readFileSync(path.join(site,'abhishek-singh.vcf'), 'utf8'));
    assert.ok(card.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
    const unfolded = card.replace(/\r\n /g,'');
    assert.match(unfolded, /^BEGIN:VCARD\r\nVERSION:3.0\r\nN:Singh;Abhishek;;;\r\nFN:Abhishek Singh\r\nTITLE:AI Automation Engineer\r\n/);
    assert.ok(unfolded.endsWith('NOTE:Skills: ' + demos.map(row => row[1]).join('\\, ') + '\r\nEND:VCARD\r\n'));

    await tab('.diagram');
    for (const [letter, index] of [['a',30], ['s',31], ['Space',57], ['Enter',41], ['0',11]]) {
      await page.keyboard.down(letter);
      assert.equal(await currentKey(), index);
      await page.keyboard.up(letter);
    }
    await tab('.play');
    await key('Enter');
    await page.waitForSelector('.playing');
    await key('Escape');
    await page.waitForSelector('.play:not(.playing)');

    // Record the actual Hairline keys, independently of the changing caption.
    await page.evaluate(() => {
      window.sequence = [];
      const groups = Array.from(document.querySelectorAll('#board svg > g > g'));
      new MutationObserver(events => {
        for (const {target} of events) {
          if (target.matches('g.pressed')) window.sequence.push(groups.indexOf(target));
        }
      }).observe(document.querySelector('#board'), {subtree:true, attributes:true, attributeFilter:['class']});
    });
    await play.click();
    await page.waitForFunction(() => window.sequence.length === 15);
    assert.deepEqual(await page.evaluate(() => window.sequence), [30,47,35,23,31,35,18,37,57,31,23,48,34,35,41]);
    assert.equal(await play.innerText(), 'Abhishek Singh');
    await page.waitForSelector('.play:not(.playing)');
    await checkDemos(page, false);
    await page.emulateMedia({reducedMotion: 'reduce'});
    await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
    await play.click();
    assert.equal(await play.innerText(), 'Abhishek Singh');
    await play.click();

    await theme.click();
    assert.equal(await theme.getAttribute('aria-checked'), 'false');
    assert.equal(await theme.getAttribute('aria-busy'), null);
    assert.equal(await page.locator('.details').evaluate(el => getComputedStyle(el).animationName), 'none');
    await page.locator('[data-skill=api]').click();
    assert.ok(await page.locator('.simulation').isVisible());
    assert.equal(await currentKey(), -1);
    await page.locator('.close').click();
    const keyA = page.locator('#board svg > g > g:nth-child(31) .key-top');
    await keyA.hover();
    assert.equal(await currentKey(), 30);
    await page.mouse.move(0, 0);
    await page.waitForSelector('.pressed', {state:'detached'});
    await page.setViewportSize({width:390, height:844});
    await keyA.tap();
    assert.equal(await currentKey(), 30);
    await page.evaluate(() => localStorage.removeItem('as-profile-theme'));
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-intro'), null);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await checkReady(page);
    await theme.tap();
    await checkLiquid(page, 'dark');
    await checkDemos(page, true);
    await page.evaluate(() => localStorage.removeItem('as-profile-theme'));
    await page.reload();
    await checkEntrance(page);
    await checkLayout(page);

    const mouse = await open({colorScheme:'dark'});
    await checkEntrance(mouse);
    await checkSweep(mouse);
    await mouse.close();

    const mobile = await open({hasTouch:true, colorScheme:'dark', viewport:{width:375,height:667}});
    await checkEntrance(mobile);
    await mobile.reload();
    await mobile.touchscreen.tap(40, 100);
    await checkReady(mobile);
    const touchSkill = mobile.locator('[data-skill=fastapi]');
    await touchSkill.tap();
    await mobile.waitForFunction(() =>
      getComputedStyle(document.querySelector('[data-skill=fastapi] .skill-label')).getPropertyValue('--sweep') === '100%');
    await touchSkill.tap();
    await mobile.waitForFunction(() =>
      getComputedStyle(document.querySelector('[data-skill=fastapi] .skill-label')).getPropertyValue('--sweep') === '0%');
    await mobile.reload();
    await mobile.emulateMedia({reducedMotion:'reduce'});
    await checkReady(mobile);
    await mobile.close();

    const staticPage = await open({javaScriptEnabled:false});
    assert.ok(await staticPage.locator('noscript img').evaluate(e => e.naturalWidth > 0));
    assert.ok(await staticPage.locator('.download').isVisible());
    assert.equal(await staticPage.locator('.skill:disabled').count(),7);
    const blocked = await open();
    await blocked.addInitScript(() => Object.defineProperty(document, 'startViewTransition', {value: undefined}));
    await blocked.addInitScript(() => Object.defineProperty(window, 'localStorage', {
      get() { throw Error('Storage unavailable'); }
    }));
    await blocked.reload();
    await blocked.keyboard.press('Escape');
    await blocked.locator('.theme').click();
    assert.equal(await blocked.locator('.theme').getAttribute('aria-checked'), 'true');
    assert.equal(await blocked.locator('.theme').getAttribute('aria-busy'), null);
    assert.deepEqual(errors, []);
    console.log('Passed entrance stages, skip, liquid masks, all seven demos, interactions, downloads, fallbacks, both themes, 16 sizes and 12 axe scans.');
  } finally {
    await browser.close();
  }
}

server.listen(0, '127.0.0.1', async () => {
  try {
    const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
    await run(process.argv[2] || 'chrome', url);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});


