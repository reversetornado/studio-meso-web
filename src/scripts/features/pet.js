/**
 * Meso Jr., the digital pet. Every .mascot on the page is alive:
 * - eyes (and a slight lean) follow the cursor
 * - click, double-click, tickle (low on the body), poke the eyes, tap the
 *   antenna, stroke him (move over him without clicking), pick him up
 *   (press and hold, then drag), spam-click him (he gets annoyed, then grumpy,
 *   then furious, then storms off and comes back), ignore him (he dozes off),
 *   scroll fast (dizzy), shake the cursor near him (dizzy), toggle the theme or
 *   the sound, type "hi" or "meso", come back to the tab, send a brief or note
 *   (happy dance), plus moods for the time of day and the season.
 * Each trigger has its own set of reactions (face + move + effect + line);
 * there are well over a hundred in total. Anger cools down over time and
 * stroking calms him faster.
 */
import { $$, reducedMotion } from '../core/util.js';
import { blip } from './audio.js';

// [eyes, mouth, move, effect, line]
const R = {
  hello: [
    ['happy', 'grin', 'jump', 'stars', 'Oh hi! You made it all the way down here!'],
    ['open', 'smile', 'wave', '', 'Hey you! I’m Meso Jr., the studio’s smallest designer.'],
    ['wink', 'smile', 'nod', '', 'Psst. Click me. Or don’t. I’m not your boss.'],
  ],
  click: [
    ['happy', 'grin', 'jump', 'stars', 'Boop! Hehe.'],
    ['wide', 'o', 'bounce', '', 'Oh! Hello again.'],
    ['open', 'smile', 'nod', '', 'Yes? Need a stand designed?'],
    ['wink', 'tongue', 'wiggle', '', 'That tickles a little.'],
    ['happy', 'smile', 'spin', 'stars', 'Wheee!'],
    ['open', 'grin', 'jump', 'notes', 'La la la, building things all day.'],
    ['stars', 'grin', 'jump', 'sparks', 'You found my favourite button. It’s me.'],
    ['open', 'smile', 'lean', '', 'I was made from 192 blocks, like the logo.'],
    ['happy', 'smile', 'bounce', 'hearts', 'You’re nice. I like you.'],
    ['wide', 'grin', 'jump', '', 'Fun fact: we’ve built stands in Dubai, Paris and Frankfurt.'],
    ['wink', 'smile', 'nod', '', 'Kajal says I’m the most on-brand employee.'],
    ['open', 'o', 'wiggle', '', 'Is it chai time yet?'],
    ['happy', 'grin', 'dance', 'notes', 'Dance break!'],
    ['open', 'smile', 'jump', '', 'Have you seen the projects page? It’s really good.'],
    ['stars', 'o', 'spin', 'sparks', 'Ooh, sparkly.'],
  ],
  annoyed: [
    ['open', 'flat', 'shake', 'sweat', 'Okay, okay, I felt that.'],
    ['sleepy', 'flat', 'nod', '', 'You’re really into clicking, huh.'],
    ['open', 'wavy', 'wiggle', 'sweat', 'Easy there, I’m handmade.'],
    ['wink', 'flat', 'lean', '', 'Personal space, please.'],
    ['open', 'frown', 'shake', '', 'Hey! That’s my face.'],
    ['sleepy', 'wavy', 'shiver', 'sweat', 'One more and I’m telling Kajal.'],
  ],
  grumpy: [
    ['mad', 'frown', 'shake', 'puff', 'Hmph.'],
    ['mad', 'flat', 'stomp', 'puff', 'I said that’s enough!'],
    ['mad', 'frown', 'turn', '', 'Not talking to you right now.'],
    ['mad', 'wavy', 'shake', 'puff', 'Grrr. I’m a cube, not a stress ball.'],
    ['mad', 'frown', 'stomp', 'puff', 'My blocks are getting loose!'],
    ['mad', 'flat', 'shiver', 'puff', 'Counting to ten. One. Two…'],
  ],
  furious: [
    ['mad', 'open', 'rage', 'puff', 'THAT’S IT!'],
    ['mad', 'grin', 'rage', 'puff', 'I’M SO RED RIGHT NOW!'],
    ['mad', 'open', 'stomp', 'puff', 'Do you click your architects like this?!'],
    ['x', 'open', 'rage', 'puff', 'SYSTEM OVERHEATING!'],
    ['mad', 'frown', 'rage', 'puff', 'I’m going to need a chai break. A long one.'],
  ],
  storm: [
    ['mad', 'frown', 'leave', 'puff', 'I’m out. Bye.'],
    ['mad', 'flat', 'leave', 'puff', 'Fine! I’ll be in the workshop.'],
  ],
  back: [
    ['sleepy', 'flat', 'peek', '', '…okay, I’m back. Be gentle.'],
    ['open', 'wavy', 'peek', '', 'I had a chai. I feel better now.'],
    ['wink', 'smile', 'peek', '', 'Forgiven. Mostly.'],
  ],
  stroke: [
    ['happy', 'smile', 'purr', 'hearts', 'Mmm, that’s nice.'],
    ['love', 'grin', 'purr', 'hearts', 'Aww. You’re my favourite visitor.'],
    ['happy', 'tongue', 'wiggle', 'hearts', 'Hehe, gentle strokes only.'],
    ['love', 'smile', 'melt', 'hearts', 'I’m melting…'],
    ['shut', 'smile', 'purr', 'hearts', 'Purrrr. Wait, cubes don’t purr.'],
    ['love', 'grin', 'bounce', 'hearts', 'Best day ever.'],
    ['happy', 'smile', 'lean', 'hearts', 'Keep going, keep going.'],
    ['shut', 'smile', 'melt', 'hearts', 'Is this what a spa feels like?'],
  ],
  calm: [
    ['sleepy', 'flat', 'purr', 'hearts', 'Okay. Okay. I’m calming down.'],
    ['happy', 'smile', 'purr', 'hearts', 'Fine. You’re forgiven.'],
    ['shut', 'wavy', 'melt', 'hearts', 'Apology accepted.'],
  ],
  flip: [
    ['stars', 'grin', 'flip', 'stars', 'Backflip! Ten out of ten.'],
    ['happy', 'open', 'flip', 'sparks', 'Did you see that?!'],
    ['x', 'wavy', 'flip', 'stars', 'Nailed it. Mostly.'],
    ['wide', 'grin', 'flip', 'stars', 'Double click, double fun.'],
  ],
  tickle: [
    ['happy', 'open', 'laugh', 'notes', 'Hahaha, not there!'],
    ['shut', 'grin', 'laugh', '', 'Hehehe, stop it!'],
    ['happy', 'tongue', 'wiggle', '', 'Ticklish! Very ticklish!'],
    ['shut', 'open', 'laugh', 'notes', 'Ha! Ha! I can’t breathe! (I don’t breathe.)'],
    ['happy', 'grin', 'bounce', '', 'My feet! Not my feet!'],
  ],
  poke: [
    ['shut', 'o', 'shake', 'sweat', 'Ow! My eye!'],
    ['wink', 'frown', 'shiver', '', 'Careful, these are hand-placed pixels.'],
    ['shut', 'wavy', 'shake', 'sweat', 'I need those to see your floor plans.'],
    ['x', 'o', 'shiver', '', 'Seeing stars now. Thanks.'],
  ],
  antenna: [
    ['wide', 'o', 'zap', 'sparks', 'Bzzt! Signal received.'],
    ['stars', 'grin', 'zap', 'sparks', 'Downloading new ideas…'],
    ['wide', 'open', 'zap', 'sparks', 'Antenna at full power!'],
    ['open', 'smile', 'zap', 'sparks', 'Beep boop. Just kidding, I’m a designer.'],
  ],
  pick: [
    ['wide', 'o', 'dangle', 'sweat', 'Whoa, put me down!'],
    ['wide', 'grin', 'dangle', '', 'I can see the whole site from up here!'],
    ['sleepy', 'wavy', 'dangle', 'sweat', 'I’m scared of heights…'],
    ['stars', 'open', 'dangle', '', 'Weeee, flying!'],
  ],
  drop: [
    ['x', 'o', 'squash', 'stars', 'Oof.'],
    ['happy', 'grin', 'squash', '', 'And he sticks the landing!'],
    ['open', 'flat', 'squash', 'sweat', 'Okay, ground is good. Ground is nice.'],
    ['wide', 'smile', 'squash', '', 'New spot. I like it.'],
  ],
  sleep: [
    ['shut', 'flat', 'sleep', 'zzz', 'Zzz…'],
    ['shut', 'o', 'sleep', 'zzz', 'Zzz… five more minutes…'],
    ['shut', 'wavy', 'sleep', 'zzz', 'Zzz… dreaming of a bigger booth…'],
  ],
  wake: [
    ['wide', 'o', 'jump', 'sweat', 'Huh?! I wasn’t sleeping!'],
    ['sleepy', 'flat', 'stretch', '', 'Mmmh, morning already?'],
    ['wide', 'grin', 'jump', '', 'I’m up! I’m up! What did I miss?'],
  ],
  dizzy: [
    ['x', 'wavy', 'dizzy', 'stars', 'Whoa, slow down, my blocks are spinning!'],
    ['x', 'o', 'dizzy', 'stars', 'That was fast. Everything is spinning.'],
    ['x', 'tongue', 'dizzy', 'stars', 'Bleh. Scroll gently, please.'],
  ],
  shake: [
    ['x', 'wavy', 'dizzy', 'stars', 'Stop waving that cursor around!'],
    ['wide', 'o', 'shiver', 'sweat', 'Is there an earthquake?!'],
  ],
  light: [
    ['wide', 'o', 'jump', 'sparks', 'Lights on! Hello, daylight.'],
    ['sleepy', 'flat', 'nod', '', 'Ahh, dark mode. Easy on the eyes.'],
  ],
  sound: [
    ['happy', 'grin', 'dance', 'notes', 'Music! Dance with me!'],
    ['open', 'smile', 'dance', 'notes', 'Ooh, this tune is soothing.'],
  ],
  mute: [['open', 'flat', 'nod', '', 'Shh. Library mode.']],
  typedHi: [
    ['happy', 'grin', 'wave', 'hearts', 'Hi! Did you just type hi to me?'],
    ['open', 'smile', 'wave', '', 'Hello hello!'],
  ],
  typedMeso: [['stars', 'grin', 'spin', 'sparks', 'That’s us! M-E-S-O!']],
  returned: [
    ['wide', 'grin', 'jump', 'stars', 'You came back! I missed you.'],
    ['happy', 'smile', 'wave', '', 'Welcome back. I kept your spot warm.'],
  ],
  cheer: [
    ['love', 'grin', 'dance', 'hearts', 'Woohoo! It’s on its way to the studio!'],
    ['stars', 'grin', 'flip', 'sparks', 'Message delivered! Happy dance!'],
  ],
  night: [
    ['sleepy', 'o', 'stretch', 'zzz', '*Yawn* Late night browsing? Me too.'],
    ['sleepy', 'smile', 'nod', '', 'The studio is dark, but I’m here.'],
  ],
  morning: [['happy', 'grin', 'stretch', '', 'Good morning! Chai’s brewing.']],
  hover: [
    ['open', 'smile', 'lean', '', ''],
    ['happy', 'smile', 'wave', '', ''],
    ['wink', 'smile', 'nod', '', ''],
  ],
  xmas: [['happy', 'grin', 'dance', 'snow', 'Ho ho ho! Like my hat?']],
  party: [['stars', 'grin', 'dance', 'sparks', 'Party hat on! Happy New Year!']],
};
export const REACTION_COUNT = Object.values(R).reduce((a, b) => a + b.length, 0);

const FX = {
  hearts: ['❤', '❤', '❤'],
  stars: ['✦', '✧', '✦'],
  sparks: ['✦', '✶', '✧', '✶'],
  notes: ['♪', '♫', '♪'],
  zzz: ['z', 'Z', 'z'],
  sweat: ['💧'],
  puff: ['💢', '💢'],
  snow: ['❄', '❅', '❄'],
};

const pick = (a) => a[(Math.random() * a.length) | 0];

class Pet {
  constructor(svg) {
    this.svg = svg;
    this.wrap = svg.parentElement;
    this.say = this.wrap.querySelector('.pet-say');
    this.pu = svg.querySelector('.m-pupils');
    this.anger = 0;
    this.clicks = [];
    this.stroke = 0;
    this.lastMove = performance.now();
    this.busy = 0;
    this.asleep = false;
    this.seen = false;
    this.used = new Map();
    this.bind();
  }
  react(kind, force) {
    const list = R[kind];
    if (!list) return;
    // avoid repeating the same line twice in a row
    let i = (Math.random() * list.length) | 0;
    if (list.length > 1 && this.used.get(kind) === i) i = (i + 1) % list.length;
    this.used.set(kind, i);
    const [eyes, mouth, move, fx, line] = list[i];
    this.face(eyes, mouth);
    this.move(move);
    if (fx) this.burst(fx);
    if (line) this.speak(line);
    clearTimeout(this.reset);
    this.reset = setTimeout(() => this.idle(), force || 2600);
    if (line) blip(kind === 'furious' || kind === 'grumpy' ? 220 : 520 + Math.random() * 400, 0.4, 0.03);
  }
  face(e, m) {
    this.svg.dataset.eyes = e;
    this.svg.dataset.mouth = m;
  }
  move(m) {
    const s = this.svg;
    s.classList.forEach((c) => c.startsWith('a-') && s.classList.remove(c));
    void s.getBBox?.();
    if (m) s.classList.add('a-' + m);
  }
  idle() {
    if (this.asleep || this.gone) return;
    const a = this.anger;
    this.face(a > 6 ? 'mad' : a > 3 ? 'sleepy' : 'open', a > 6 ? 'frown' : a > 3 ? 'flat' : 'smile');
    this.move('');
  }
  speak(t) {
    if (!this.say) return;
    this.say.textContent = t;
    this.say.classList.remove('on');
    void this.say.offsetWidth;
    this.say.classList.add('on');
    clearTimeout(this.sayT);
    this.sayT = setTimeout(() => this.say.classList.remove('on'), 2400 + t.length * 30);
  }
  burst(kind) {
    const g = FX[kind];
    if (!g) return;
    for (let i = 0; i < 5; i++) {
      const s = document.createElement('i');
      s.className = 'pet-fx pet-fx-' + kind;
      s.textContent = pick(g);
      s.style.setProperty('--x', `${(Math.random() - 0.5) * 120}px`);
      s.style.setProperty('--r', `${(Math.random() - 0.5) * 60}deg`);
      s.style.animationDelay = `${i * 0.08}s`;
      s.style.left = `${30 + Math.random() * 40}%`;
      this.wrap.append(s);
      setTimeout(() => s.remove(), 1800);
    }
  }
  setAnger(v) {
    this.anger = Math.max(0, Math.min(10, v));
    this.svg.style.setProperty('--mad', (this.anger / 10).toFixed(2));
  }
  wakeUp() {
    if (!this.asleep) return;
    this.asleep = false;
    this.svg.classList.remove('a-sleep');
    this.react('wake');
  }
  zone(e) {
    const r = this.svg.getBoundingClientRect();
    const y = (e.clientY - r.top) / r.height,
      x = (e.clientX - r.left) / r.width;
    if (y < 0.26) return 'antenna';
    if (y > 0.36 && y < 0.56 && ((x > 0.26 && x < 0.45) || (x > 0.55 && x < 0.74))) return 'poke';
    if (y > 0.72) return 'tickle';
    return 'body';
  }
  click(e) {
    if (this.gone) return;
    this.wakeUp();
    const now = performance.now();
    this.clicks = this.clicks.filter((t) => now - t < 2200);
    this.clicks.push(now);
    const n = this.clicks.length;
    if (n >= 3) this.setAnger(this.anger + (n >= 5 ? 2 : 1));
    if (this.anger >= 10) return this.storm();
    if (this.anger >= 7) return this.react('furious');
    if (this.anger >= 4) return this.react('grumpy');
    if (this.anger >= 2 && n >= 3) return this.react('annoyed');
    const z = this.zone(e);
    if (z === 'antenna') return this.react('antenna');
    if (z === 'poke') return this.react('poke');
    if (z === 'tickle') return this.react('tickle');
    this.react('click');
  }
  storm() {
    this.react('storm', 1400);
    this.gone = true;
    setTimeout(() => {
      this.svg.classList.add('a-away');
      this.say?.classList.remove('on');
    }, 1300);
    setTimeout(() => {
      this.gone = false;
      this.svg.classList.remove('a-away');
      this.setAnger(3);
      this.react('back', 3200);
    }, 6500);
  }
  bind() {
    const s = this.svg;
    let downAt = 0,
      held = false,
      holdT,
      sx = 0,
      sy = 0,
      dragged = false;
    s.addEventListener('pointerdown', (e) => {
      downAt = performance.now();
      sx = e.clientX;
      sy = e.clientY;
      dragged = false;
      holdT = setTimeout(() => {
        held = true;
        s.setPointerCapture?.(e.pointerId);
        this.wakeUp();
        this.react('pick', 99999);
      }, 450);
    });
    s.addEventListener('pointermove', (e) => {
      if (held) {
        dragged = true;
        const dx = e.clientX - sx,
          dy = Math.min(0, e.clientY - sy);
        this.wrap.style.setProperty('--dx', `${Math.max(-160, Math.min(160, dx))}px`);
        this.wrap.style.setProperty('--dy', `${Math.max(-140, dy)}px`);
        this.svg.style.setProperty('--sw', `${Math.max(-25, Math.min(25, e.movementX * 2))}deg`);
      } else if (!e.buttons) {
        // stroking: moving over him without pressing
        this.stroke += Math.hypot(e.movementX || 0, e.movementY || 0);
        if (this.stroke > 420) {
          this.stroke = 0;
          this.wakeUp();
          if (this.anger > 2) {
            this.setAnger(this.anger - 3);
            this.react('calm');
          } else this.react('stroke');
        }
      }
    });
    const up = (e) => {
      clearTimeout(holdT);
      if (held) {
        held = false;
        this.wrap.classList.add('landing');
        this.wrap.style.setProperty('--dx', '0px');
        this.wrap.style.setProperty('--dy', '0px');
        this.svg.style.setProperty('--sw', '0deg');
        setTimeout(() => this.wrap.classList.remove('landing'), 600);
        this.react('drop');
        return;
      }
      if (e.type === 'pointerup' && performance.now() - downAt < 450 && !dragged) this.click(e);
    };
    s.addEventListener('pointerup', up);
    s.addEventListener('pointercancel', up);
    s.addEventListener('dblclick', (e) => {
      e.preventDefault();
      if (this.anger < 4 && !this.gone) this.react('flip');
    });
    s.addEventListener('pointerenter', () => {
      this.stroke = 0;
      if (!this.asleep && !this.busyHover && this.anger < 3) {
        this.busyHover = true;
        this.react('hover', 1400);
        setTimeout(() => (this.busyHover = false), 4000);
      }
    });
    s.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.react('click');
      }
    });
    s.tabIndex = 0;
    new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      if (e.isIntersecting && !this.seen) {
        this.seen = true;
        const h = +new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          hour12: false,
        }).format(new Date());
        const hat = document.documentElement.dataset.hat;
        setTimeout(
          () =>
            this.react(
              hat === 'xmas'
                ? 'xmas'
                : hat === 'party'
                  ? 'party'
                  : h >= 22 || h < 5
                    ? 'night'
                    : h < 11
                      ? 'morning'
                      : 'hello',
              3200,
            ),
          500,
        );
      }
    }).observe(s);
  }
  look(x, y) {
    if (!this.visible || !this.pu) return;
    const r = this.svg.getBoundingClientRect();
    const dx = x - (r.left + r.width / 2),
      dy = y - (r.top + r.height * 0.4);
    const d = Math.hypot(dx, dy) || 1,
      k = Math.min(1, d / 260) * 0.5;
    this.pu.style.transform = `translate(${((dx / d) * k).toFixed(2)}px, ${((dy / d) * k).toFixed(2)}px)`;
    this.svg.style.setProperty('--lean', `${Math.max(-6, Math.min(6, dx / 60)).toFixed(1)}deg`);
  }
}

export function initPets() {
  const pets = $$('svg.mascot:not(.pilot)').map((s) => new Pet(s));
  if (!pets.length) return;
  const all = (k) => pets.forEach((p) => p.visible && !p.gone && !p.asleep && p.react(k));

  // eyes follow, idle -> sleep, cursor shake -> dizzy
  let lx = 0,
    ly = 0,
    shake = 0,
    lastDir = 0;
  addEventListener(
    'pointermove',
    (e) => {
      const dx = e.clientX - lx;
      const dir = Math.sign(dx);
      if (Math.abs(dx) > 30 && dir && dir !== lastDir) shake++;
      lastDir = dir || lastDir;
      lx = e.clientX;
      ly = e.clientY;
      const now = performance.now();
      pets.forEach((p) => {
        p.lastMove = now;
        if (p.asleep && p.visible) p.wakeUp();
        if (!reducedMotion) p.look(lx, ly);
      });
    },
    { passive: true },
  );
  setInterval(() => {
    if (shake > 7) all('shake');
    shake = 0;
    const now = performance.now();
    pets.forEach((p) => {
      // cool down
      if (p.anger > 0 && !p.gone) p.setAnger(p.anger - 0.25);
      if (p.visible && !p.asleep && !p.gone && now - p.lastMove > 22000) {
        p.asleep = true;
        p.react('sleep', 1e9);
      }
    });
  }, 1000);

  // scroll too fast -> dizzy
  let ly2 = scrollY,
    lt = performance.now(),
    dz = 0;
  addEventListener(
    'scroll',
    () => {
      // sampled every ~120ms: reading scrollY on every scroll event forced a
      // page layout each time and made scrolling stutter
      const now = performance.now();
      if (now - lt < 120) return;
      const v = Math.abs(scrollY - ly2) / Math.max(1, now - lt);
      ly2 = scrollY;
      lt = now;
      if (v > 6 && now - dz > 6000) {
        dz = now;
        all('dizzy');
      }
    },
    { passive: true },
  );

  // theme and sound toggles
  new MutationObserver(() => all('light')).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  document
    .querySelector('#snd')
    ?.addEventListener('click', () =>
      setTimeout(() => all(document.querySelector('#snd').classList.contains('on') ? 'sound' : 'mute'), 50),
    );

  // typing to him
  let typed = '';
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    typed = (typed + e.key.toLowerCase()).slice(-8);
    if (/(^|[^a-z])(hi|hello|hey)$/.test(typed)) all('typedHi');
    if (typed.endsWith('meso')) all('typedMeso');
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) setTimeout(() => all('returned'), 400);
  });
  addEventListener('pet:cheer', () => pets.forEach((p) => p.react('cheer', 3000)));
}
