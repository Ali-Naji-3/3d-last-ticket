import '@fontsource-variable/big-shoulders';
import '@fontsource-variable/hanken-grotesk';
import './style.css';
import { CUTS } from './film/shots';
import type { Film } from './film/film';
import { CHAPTERS } from './story';
import { OWNER } from './site';
import { createControlRoom } from './ui/controlRoom';
import { byId } from './ui/dom';
import { createHud } from './ui/hud';
import { setUpPing } from './ui/ping';
import { Scroll } from './ui/scroll';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = byId('view', HTMLCanvasElement), veil = byId('veil', HTMLElement), body = document.body;
const sections = CHAPTERS.map((name) => {
  const found = document.querySelector<HTMLElement>(`[data-ch="${name}"]`);
  if (!found) throw new Error(`No section for chapter ${name}`);
  return found;
});

const sign = (): void => {
  const owner = byId('owner', HTMLElement);
  if (OWNER.name) owner.append(Object.assign(document.createElement('b'), { textContent: OWNER.name }));
  if (OWNER.role) owner.append(Object.assign(document.createElement('span'), { textContent: OWNER.role }));
  const links = [...(OWNER.email ? [{ label: OWNER.email, url: `mailto:${OWNER.email}` }] : []), ...OWNER.links];
  for (const { label, url } of links) owner.append(Object.assign(document.createElement('a'), { textContent: label, href: url }));
};

async function loadFilm(): Promise<Film | null> {
  try {
    const { Film } = await import('./film/film');
    // Signs in the 3D world are painted once, so their lettering has to be ready first.
    await Promise.race([
      Promise.all([document.fonts.load('800 40px "Big Shoulders Variable"'), document.fonts.load('600 40px "Hanken Grotesk Variable"')]),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
    const film = new Film(canvas);
    await film.warmUp();
    return film;
  } catch (error) {
    console.error(error);
    byId('loading', HTMLElement).textContent = 'This browser couldn’t start the 3D film. The story and the control room still work.';
    body.classList.add('flat');
    return null;
  }
}

async function start(): Promise<void> {
  sign();
  setUpPing();
  const hud = createHud();
  const scroll = new Scroll(sections, (playing) => {
    body.classList.toggle('playing', playing);
    byId('toggle', HTMLButtonElement).setAttribute('aria-label', playing ? 'Pause the film' : 'Play the film');
  });
  byId('play', HTMLButtonElement).addEventListener('click', () => scroll.play());
  byId('toggle', HTMLButtonElement).addEventListener('click', () => (scroll.playing ? scroll.stop() : scroll.play()));

  const film = await loadFilm();
  const room = createControlRoom(film?.centre ?? null);
  const resize = (): void => { scroll.measure(); film?.resize(); };
  addEventListener('resize', resize);
  new ResizeObserver(resize).observe(byId('top', HTMLElement));

  const look = { x: 0, y: 0 }, pointer = { x: 0, y: 0 }, frame = { x: 0, y: 0 };
  let down: { x: number; y: number } | null = null;
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || calm) return;
    pointer.x = (e.clientX / innerWidth) * 2 - 1; pointer.y = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    const still = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8;
    down = null;
    const server = still && f >= 7 ? film?.serverAt(e.clientX, e.clientY) ?? null : null;
    if (server !== null) room.toggle(server);
  });
  canvas.addEventListener('pointermove', (e) => { canvas.style.cursor = f >= 7 && film?.serverAt(e.clientX, e.clientY) != null ? 'pointer' : ''; });

  let f = scroll.position, last = performance.now();
  const captions = sections.map((s) => s.querySelector<HTMLElement>('.cap'));
  const loop = (now: number): void => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    scroll.tick(dt);
    room.tick(dt);
    const target = scroll.position;
    // Glide towards the scroll position, but jump when a link skips whole chapters.
    f = calm || Math.abs(target - f) > 1.1 ? target : f + (target - f) * (1 - Math.exp(-dt * 7));
    body.classList.toggle('free', target >= 6.97);
    hud(f);
    const control = sections.at(-1)?.getBoundingClientRect();
    if (!film || !control || control.bottom < 0) return;

    const w = canvas.clientWidth, h = innerHeight - 56, wide = w >= 900, inRoom = f >= 7;
    const cap = captions[Math.min(captions.length - 1, Math.floor(f))], capTop = (cap?.getBoundingClientRect().top ?? innerHeight) - 56;
    const aimX = wide ? (w + Math.min(w * 0.39, 450) + w * 0.04) / 2 : w / 2;
    const aimY = wide ? h * 0.45 : Math.max(h * 0.3, Math.min(capTop, h * 0.62)) / 2;
    const ease = frame.x === 0 ? 1 : 1 - Math.exp(-dt * 5);
    frame.x += (aimX - frame.x) * ease; frame.y += (aimY - frame.y) * ease;
    look.x += (pointer.x * (inRoom ? 0.5 : 1) - look.x) * (1 - Math.exp(-dt * 3)); look.y += (pointer.y * (inRoom ? 0.5 : 1) - look.y) * (1 - Math.exp(-dt * 3));
    const cut = Math.max(0, ...CUTS.map((c) => 1 - Math.abs(f - c) / 0.03));
    veil.style.opacity = String(calm ? 0 : cut);
    film.render(f, dt, frame, look);
  };
  requestAnimationFrame((t) => { last = t; loop(t); if (film) body.classList.add('ready'); else body.classList.add('ready', 'flat'); });
}

start().catch((error: unknown) => {
  console.error(error);
  byId('loading', HTMLElement).textContent = 'Something went wrong while starting the page. Reload to try again.';
});
