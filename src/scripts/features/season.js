/**
 * The last section: a greeting for whatever is being celebrated next, in India
 * and around the world, with a live countdown, a matching pixel animation and
 * a line that changes with the time of day in Delhi. Also dresses the mascot
 * for the occasion and lets its eyes follow the cursor.
 *
 * Movable festival dates are listed per year (checked against public holiday
 * calendars); fixed-date ones repeat every year.
 */
import { $, lite, reducedMotion } from '../core/util.js';

const FIXED = [
  {
    m: 0,
    d: 1,
    n: 'New Year',
    h: 'Happy New Year',
    em: 'Let’s build something big.',
    p: 'New year, new spaces, bolder ideas. We can’t wait to see what you dream up next.',
    fx: 'spark',
    hat: 'party',
  },
  {
    m: 0,
    d: 13,
    n: 'Lohri',
    h: 'Happy Lohri',
    em: 'from our fire to yours.',
    p: 'Bonfires, rewri and long winter evenings. Here’s to a warm and bountiful season.',
    fx: 'ember',
  },
  {
    m: 0,
    d: 14,
    n: 'Makar Sankranti',
    h: 'Happy Makar Sankranti',
    em: 'and a happy Pongal.',
    p: 'Kites up, spirits higher. May this harvest season bring you sweet beginnings.',
    fx: 'kite',
  },
  {
    m: 0,
    d: 26,
    n: 'Republic Day',
    h: 'Happy Republic Day',
    em: 'Proudly designed in India.',
    p: 'Every space we build carries a little bit of home. Here’s to the country that inspires it.',
    fx: 'flag',
    flag: 'IN',
  },
  {
    m: 3,
    d: 14,
    n: 'Baisakhi',
    h: 'Happy Baisakhi',
    em: 'Here’s to a golden harvest.',
    p: 'Fresh beginnings, full fields and plenty of bhangra. Wishing you a joyful season.',
    fx: 'bloom',
  },
  {
    m: 7,
    d: 15,
    n: 'Independence Day',
    h: 'Happy Independence Day',
    em: 'Free to dream big.',
    p: 'From Delhi to the world, proudly Indian in every corner we design.',
    fx: 'flag',
    flag: 'IN',
  },
  {
    m: 11,
    d: 2,
    n: 'UAE National Day',
    h: 'Eid Al Etihad Mubarak',
    em: 'to all our friends in Dubai.',
    p: 'From the pavilions we built there to the people we built them with: happy National Day, UAE.',
    fx: 'flag',
    flag: 'AE',
    where: 'Celebrated in Dubai, where we’ve built pavilions.',
  },
  {
    m: 9,
    d: 3,
    n: 'German Unity Day',
    h: 'Happy German Unity Day',
    em: 'Alles Gute nach Frankfurt.',
    p: 'To our friends at Ambiente and across Germany, a very happy Tag der Deutschen Einheit.',
    fx: 'flag',
    flag: 'DE',
    where: 'Celebrated in Frankfurt, where our stands stood at Ambiente.',
  },
  {
    m: 9,
    d: 29,
    n: 'Türkiye Republic Day',
    h: 'Cumhuriyet Bayramı kutlu olsun',
    em: 'Happy Republic Day, Türkiye.',
    p: 'Warm wishes to Istanbul and everyone we’ve worked with there.',
    fx: 'flag',
    flag: 'TR',
    where: 'Celebrated in Istanbul, where we’ve built pavilions.',
  },
  {
    m: 6,
    d: 14,
    n: 'Bastille Day',
    h: 'Bonne fête nationale',
    em: 'Happy Bastille Day, Paris.',
    p: 'Vive la France, and vive the people we’ve built with in Paris.',
    fx: 'flag',
    flag: 'FR',
    where: 'Celebrated in Paris, where we’ve built pavilions.',
  },
  {
    m: 11,
    d: 25,
    n: 'Christmas',
    h: 'Merry Christmas',
    em: 'from all of us at MESO.',
    p: 'May your days be merry, your spaces warm and your holidays full of the people you love.',
    fx: 'snow',
    hat: 'xmas',
    where: 'From Delhi to Frankfurt and Paris: the season of lights, markets and long dinners.',
  },
];
const MOVABLE = {
  2027: [
    {
      m: 2,
      d: 6,
      n: 'Maha Shivaratri',
      h: 'Har Har Mahadev',
      em: 'A blessed Maha Shivaratri.',
      p: 'A night of stillness and light. Wishing you peace and clarity.',
      fx: 'bloom',
    },
    {
      m: 2,
      d: 10,
      n: 'Eid al-Fitr',
      h: 'Eid Mubarak',
      em: 'from all of us at MESO.',
      p: 'May your table be full and your home full of laughter. Warm wishes to you and yours.',
      fx: 'moon',
    },
    {
      m: 2,
      d: 22,
      n: 'Holi',
      h: 'Happy Holi',
      em: 'Life’s better in colour.',
      p: 'We love colour almost as much as you do. Have a bright, loud, joyful Holi.',
      fx: 'colour',
    },
    {
      m: 3,
      d: 7,
      n: 'Ugadi and Gudi Padwa',
      h: 'Happy Ugadi',
      em: 'and a happy Gudi Padwa.',
      p: 'A new year, a new chapter. Here’s to a sweet start.',
      fx: 'bloom',
    },
    {
      m: 4,
      d: 17,
      n: 'Eid al-Adha',
      h: 'Eid Mubarak',
      em: 'Wishing you a blessed Bakrid.',
      p: 'Togetherness, generosity and good food. Warm wishes from the studio.',
      fx: 'moon',
    },
    {
      m: 7,
      d: 17,
      n: 'Raksha Bandhan',
      h: 'Happy Raksha Bandhan',
      em: 'Here’s to the bonds that hold.',
      p: 'Good design is a bit like a rakhi: it’s about the people it ties together.',
      fx: 'bloom',
    },
    {
      m: 7,
      d: 25,
      n: 'Janmashtami',
      h: 'Happy Janmashtami',
      em: 'Wishing you joy and butter.',
      p: 'Celebrations, songs and a little mischief. Have a beautiful Janmashtami.',
      fx: 'bloom',
    },
    {
      m: 8,
      d: 4,
      n: 'Ganesh Chaturthi',
      h: 'Ganpati Bappa Morya',
      em: 'A happy Ganesh Chaturthi.',
      p: 'May every new beginning be blessed with wisdom and a clear road ahead.',
      fx: 'bloom',
    },
    {
      m: 8,
      d: 12,
      n: 'Onam',
      h: 'Happy Onam',
      em: 'A flower carpet of good wishes.',
      p: 'From our studio to your pookalam, wishing you a bountiful Onam.',
      fx: 'bloom',
    },
    {
      m: 9,
      d: 9,
      n: 'Dussehra',
      h: 'Happy Dussehra',
      em: 'Good always wins.',
      p: 'Here’s to courage, new starts and good triumphing over everything else.',
      fx: 'ember',
    },
    {
      m: 9,
      d: 29,
      n: 'Diwali',
      h: 'Happy Diwali',
      em: 'May your spaces glow.',
      p: 'Lights, sweets and full homes. Wishing you a bright and prosperous Diwali.',
      fx: 'diya',
    },
    {
      m: 10,
      d: 14,
      n: 'Guru Nanak Jayanti',
      h: 'Happy Gurpurab',
      em: 'Light, service and kindness.',
      p: 'Wishing you a peaceful Guru Nanak Jayanti.',
      fx: 'diya',
    },
  ],
};
const DAY = 864e5;

// "today" as a date in India time, so the greeting matches the studio
function istNow() {
  const n = new Date();
  return new Date(n.getTime() + (330 + n.getTimezoneOffset()) * 6e4);
}
function list(year) {
  return [...FIXED, ...(MOVABLE[year] || [])].map((f) => ({ ...f, at: new Date(year, f.m, f.d) }));
}
function upcoming(now) {
  const y = now.getFullYear();
  const today = new Date(y, now.getMonth(), now.getDate());
  return [...list(y), ...list(y + 1)]
    .filter((f) => f.at.getTime() >= today.getTime() - DAY) // keep the day after too
    .sort((a, b) => a.at - b.at);
}

const fmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });

export const SCENE = { f: null };
let FX = 'snow',
  hot = false;

function render() {
  const now = istNow();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const all = upcoming(now);
  const f = all[0];
  const days = Math.round((f.at - today) / DAY);
  const isDay = days <= 0;
  hot = isDay;
  FX = days <= 45 ? f.fx : now.getMonth() <= 1 || now.getMonth() === 11 ? 'snow' : 'bloom';
  document.documentElement.dataset.hat = days <= 30 && f.hat ? f.hat : '';

  $('#seasonK').textContent = isDay
    ? days < 0
      ? `${f.n} was yesterday, the cheer lasts longer`
      : `It’s ${f.n} today`
    : days === 1
      ? `${f.n} is tomorrow`
      : `${f.n} is ${days} days away`;
  $('#seasonH').innerHTML = `${f.h}<em>${f.em}</em>`;
  $('#seasonP').textContent = f.p;
  $('#seasonWhere').textContent = f.where || 'And whatever the occasion, wherever it is, we’ll be there building it.';
  SCENE.f = days <= 45 ? f : { fx: FX, n: 'season' };

  const h = now.getHours();
  const t = now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
  $('#seasonTod').textContent =
    h < 5
      ? `It’s ${t} in Delhi. The studio’s asleep, but the ideas aren’t.`
      : h < 12
        ? `Good morning from Delhi, where it’s ${t} and the chai is fresh.`
        : h < 17
          ? `Good afternoon from Delhi. It’s ${t}, and we’re deep in drawings.`
          : h < 21
            ? `Good evening from Delhi. It’s ${t}, and the lights are still on.`
            : `It’s ${t} in Delhi. Wrapping up, dreaming about tomorrow.`;

  $('#seasonNext').innerHTML = all
    .slice(1, 4)
    .map((x) => `<li><b>${x.n}</b><span>${fmt.format(x.at)} · in ${Math.round((x.at - today) / DAY)} days</span></li>`)
    .join('');

  // live countdown to midnight of the day, India time
  const box = $('#seasonCount');
  const tick = () => {
    const ms = all[0].at - istNow();
    if (ms <= 0) {
      box.innerHTML = '<span class="sc-now">Celebrating right now</span>';
      return;
    }
    const u = [
      [Math.floor(ms / DAY), 'days'],
      [Math.floor(ms / 36e5) % 24, 'hours'],
      [Math.floor(ms / 6e4) % 60, 'mins'],
      [Math.floor(ms / 1e3) % 60, 'secs'],
    ];
    box.innerHTML = u.map(([v, l]) => `<span><b>${String(v).padStart(2, '0')}</b><i>${l}</i></span>`).join('');
  };
  tick();
  clearInterval(render.t);
  render.t = setInterval(tick, 1000);
}

/* ---------- the pixel animation behind the card ---------- */
function startFx() {
  const cv = $('#seasonFx');
  if (!cv || reducedMotion) return;
  const ctx = cv.getContext('2d');
  let W = 0,
    H = 0,
    P = [],
    run = false,
    last = 0;
  const dpr = Math.min(devicePixelRatio || 1, lite ? 1 : 2);
  const size = () => {
    const r = cv.getBoundingClientRect();
    W = r.width;
    H = r.height;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const N = lite ? 50 : 110;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ink = () => (document.documentElement.dataset.theme === 'light' ? '#2a1b16' : '#ffffff');
  const PAL = {
    colour: ['#f1582d', '#ff3d8b', '#ffc21a', '#2fb8ff', '#46d37a', '#9b5cff'],
    flag: ['#ff9933', '#ffffff', '#138808'],
    spark: ['#f1582d', '#ffb347', '#ffd76a', '#ffffff'],
    diya: ['#f1582d', '#ffb347', '#ffd76a'],
    ember: ['#f1582d', '#ff8a5f', '#ffb347'],
    bloom: ['#f1582d', '#ff8a5f', '#ffc2a8', '#ffd76a'],
    kite: ['#f1582d', '#ffc21a', '#2fb8ff', '#46d37a'],
  };
  const spawn = (init) => {
    const pal = PAL[FX] || ['#f1582d'];
    const c = pal[(Math.random() * pal.length) | 0];
    switch (FX) {
      case 'snow':
        return {
          x: rnd(0, W),
          y: init ? rnd(0, H) : -8,
          vx: 0,
          vy: rnd(14, 40),
          s: rnd(2, 5),
          c: Math.random() < 0.15 ? '#f1582d' : ink(),
          a: rnd(0.3, 0.9),
          w: rnd(0, 6),
        };
      case 'ember':
      case 'diya':
      case 'flag':
        return {
          x: rnd(0, W),
          y: init ? rnd(0, H) : H + 8,
          vx: rnd(-6, 6),
          vy: -rnd(16, 46),
          s: rnd(2, 5),
          c: FX === 'flag' && c === '#ffffff' ? ink() : c,
          a: rnd(0.4, 1),
          w: rnd(0, 6),
          f: 1,
        };
      case 'bloom':
        return {
          x: rnd(0, W),
          y: init ? rnd(0, H) : -8,
          vx: rnd(4, 14),
          vy: rnd(10, 26),
          s: rnd(3, 6),
          c,
          a: rnd(0.35, 0.85),
          w: rnd(0, 6),
          r: rnd(0, 6),
        };
      case 'kite':
        return {
          x: init ? rnd(0, W) : -20,
          y: rnd(H * 0.05, H * 0.7),
          vx: rnd(16, 34),
          vy: rnd(-6, 2),
          s: rnd(6, 12),
          c,
          a: rnd(0.5, 0.9),
          w: rnd(0, 6),
          k: 1,
        };
      case 'moon':
        return {
          x: rnd(0, W),
          y: rnd(0, H),
          vx: 0,
          vy: 0,
          s: rnd(1.5, 3.5),
          c: Math.random() < 0.3 ? '#ffd76a' : ink(),
          a: 0,
          w: rnd(0, 6),
          tw: 1,
        };
      default:
        return null; // spark and colour are bursts
    }
  };
  const burst = () => {
    const pal = PAL[FX] || PAL.spark;
    const x = rnd(W * 0.08, W * 0.92),
      y = rnd(H * 0.1, H * 0.6),
      n = lite ? 18 : 34;
    const c0 = pal[(Math.random() * pal.length) | 0];
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2,
        v = rnd(40, FX === 'colour' ? 120 : 160);
      P.push({
        x,
        y,
        vx: Math.cos(ang) * v,
        vy: Math.sin(ang) * v,
        s: rnd(2, 5),
        c: FX === 'colour' ? c0 : pal[(Math.random() * pal.length) | 0],
        a: 1,
        life: rnd(1, 1.8),
        g: FX === 'colour' ? 30 : 60,
        b: 1,
      });
    }
  };
  const reset = () => {
    P = [];
    for (let i = 0; i < N; i++) {
      const p = spawn(true);
      if (p) P.push(p);
    }
  };
  let mode = '',
    nextBurst = 0;
  const frame = (t) => {
    if (!run) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    if (mode !== FX) {
      mode = FX;
      reset();
    }
    ctx.clearRect(0, 0, W, H);
    if (FX === 'moon') {
      // a pixel crescent in the corner
      const mx = W * 0.86,
        my = H * 0.22,
        r = Math.min(W, H) * 0.09;
      ctx.fillStyle = '#ffd76a';
      for (let y = -r; y < r; y += 4)
        for (let x = -r; x < r; x += 4)
          if (x * x + y * y < r * r && (x - r * 0.45) ** 2 + (y + r * 0.2) ** 2 > (r * 0.8) ** 2)
            ctx.fillRect(mx + x, my + y, 3.4, 3.4);
    }
    if ((FX === 'spark' || FX === 'colour' || (hot && FX !== 'moon')) && t > nextBurst) {
      burst();
      nextBurst = t + rnd(500, hot ? 900 : 1500);
    }
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.w = (p.w || 0) + dt;
      if (p.b) {
        p.vy += p.g * dt;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.life -= dt;
        p.a = Math.max(0, p.life / 1.4);
        if (p.life <= 0) {
          P.splice(i, 1);
          continue;
        }
      }
      if (p.tw) p.a = 0.25 + 0.6 * Math.abs(Math.sin(p.w * 1.3));
      p.x += (p.vx + (p.b || p.k ? 0 : Math.sin(p.w * 1.4) * 10)) * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = p.a;
      ctx.fillStyle = p.c;
      if (p.k) {
        // a pixel kite: a diamond of four squares with a tail
        const s = p.s / 2;
        ctx.fillRect(p.x, p.y - s, s, s);
        ctx.fillRect(p.x - s, p.y, s, s);
        ctx.fillRect(p.x + s, p.y, s, s);
        ctx.fillRect(p.x, p.y + s, s, s);
        ctx.fillRect(p.x, p.y, s, s);
        ctx.globalAlpha = p.a * 0.5;
        for (let k = 1; k < 4; k++) ctx.fillRect(p.x - k * 3, p.y + s + k * 3 + Math.sin(p.w * 4 + k) * 2, 2, 2);
      } else ctx.fillRect(p.x, p.y, p.s, p.s);
      if (!p.b && (p.y > H + 10 || p.y < -12 || p.x > W + 24 || p.x < -24)) {
        const q = spawn(false);
        if (q) P[i] = q;
        else P.splice(i, 1);
      }
    }
    ctx.globalAlpha = 1;
  };
  size();
  addEventListener('resize', size);
  new IntersectionObserver(([e]) => {
    const was = run;
    run = e.isIntersecting;
    if (run && !was) {
      size();
      last = performance.now();
      requestAnimationFrame(frame);
    }
  }).observe(cv);
}

export function initSeason() {
  if (!$('#seasonCard')) return;
  render();
  setInterval(render, 60000);
  startFx();
  import('./scene-fest.js').then((m) => m.initScene(SCENE));
  import('./saver.js').then((m) => m.initSaver());
}
