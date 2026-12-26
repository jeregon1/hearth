// Screen brightness, for TVs that report it (capabilities.brightness): a panel
// that opens from the remote's top bar in every mode, and the channel control,
// which one tap turns into a brightness control and back.
import { feedback, haptic, prefs, savePrefs } from './feel.js';
import { createLevel, edgeSlider } from './levels.js';

const STEP = 5;
const PRESETS = [['Night', 20], ['Day', 60], ['Max', 100]];

export function createBrightness({ api, note, getTv, openSheet }) {
  const $ = (s) => document.querySelector(s);
  const sheet = $('#brightSheet');
  sheet.innerHTML = `<div class="sheet-grip"></div>
    <h3>Brightness</h3>
    <p class="sub" id="brightTv"></p>
    <div class="bright-row">
      <input type="range" id="brightRange" min="0" max="100" aria-label="Brightness">
      <input type="number" id="brightNum" class="mono" min="0" max="100" inputmode="numeric" enterkeyhint="done" aria-label="Brightness, 0 to 100">
    </div>
    <div class="bright-presets">${PRESETS.map(([name, v]) => `<button type="button" class="chip big" data-press="up" data-bright="${v}">${name}<small class="mono">${v}</small></button>`).join('')}</div>`;
  const range = $('#brightRange');
  const num = $('#brightNum');

  // `settle`: the next step counts from here, and a level the TV reports late would undo the last one.
  const level = createLevel({ api, note, getTv, field: 'brightness', settle: 800, draw });
  const can = (t) => Boolean(t?.capabilities?.brightness && t.state?.brightness != null);
  const onRail = (t) => can(t) && Boolean(prefs.brightRail?.[t.id]);
  const step = (up, { repeat } = {}) => {
    feedback(repeat ? 'tick' : 'key');
    level.set((level.of(getTv()) ?? 0) + (up ? STEP : -STEP));
  };
  const slider = edgeSlider($('#brightSlider'), { level, getTv, can, span: 100, step });

  function draw(t) {
    const v = level.of(t) ?? 0;
    const remote = $('#remote');
    remote.classList.toggle('can-bright', can(t));
    remote.classList.toggle('bright-rail', onRail(t));
    for (const el of document.querySelectorAll('[data-action="rail"]')) {
      el.disabled = !can(t);
      if (can(t)) el.setAttribute('aria-label', onRail(t) ? 'Switch to channels' : 'Switch to brightness');
      else el.removeAttribute('aria-label');
    }
    slider.draw(t);
    $('#brightVal').textContent = v;
    $('#brightTv').textContent = t.name;
    range.value = v;
    range.style.setProperty('--level', `${v}%`);
    if (document.activeElement !== num) num.value = v;
    for (const b of sheet.querySelectorAll('[data-bright]')) b.classList.toggle('active', Number(b.dataset.bright) === v);
  }

  const setOnce = (v) => {
    level.grab();
    level.set(v);
    level.release();
  };
  range.addEventListener('pointerdown', level.grab);
  range.addEventListener('keydown', level.grab);
  range.addEventListener('input', () => {
    if (level.set(range.value)) haptic('tick');
  });
  // A touch or a key that leaves the level alone sends no `change`.
  for (const end of ['change', 'pointerup', 'pointercancel', 'keyup', 'blur']) range.addEventListener(end, level.release);
  num.addEventListener('focus', () => num.select());
  num.addEventListener('keydown', (e) => e.key === 'Enter' && num.blur());
  num.addEventListener('change', () => num.value !== '' && setOnce(num.value));
  num.addEventListener('blur', () => {
    num.value = level.of(getTv()) ?? 0; // left empty, or over 100
  });

  let releaseTimer = 0;
  return {
    draw,
    open() {
      haptic('tap');
      openSheet('#brightSheet');
    },
    // The channel control becomes a brightness control, or goes back; kept per TV.
    toggleRail() {
      const t = getTv();
      savePrefs({ brightRail: { ...prefs.brightRail, [t.id]: !onRail(t) } });
      haptic('tap');
      draw(t);
    },
    // A preset ("60"), or one step of the rocker ("up"/"down", which repeats while held).
    press(what, { repeat } = {}) {
      if (what !== 'up' && what !== 'down') {
        feedback('success');
        return setOnce(what);
      }
      if (!repeat) level.grab();
      step(what === 'up', { repeat });
      clearTimeout(releaseTimer);
      releaseTimer = setTimeout(level.release, 400);
    },
  };
}
