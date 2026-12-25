import type { Centre } from '../film/centre';
import { Sale, type SaleStats } from '../sim/sale';
import { byId, count } from './dom';

const SERVERS = 8, SEATS = 200;
/** The sale is over in a couple of seconds, so it is shown at a third of its real speed. */
const SLOW = 1 / 3;

export interface ControlRoom { toggle: (server: number) => void; tick: (dt: number) => void }

export function verdict(s: SaleStats, buyers: number, lock: boolean, running: number): string {
  const missed = s.gaveUp > 0 ? ` ${count(s.gaveUp)} ${s.gaveUp === 1 ? 'person' : 'people'} gave up after three seconds.` : '';
  if (running === 0 && s.sold === 0) return 'Nothing is running, so nobody was answered. Switch a machine on and try again.';
  if (s.double > 0) return `${count(s.double)} people hold a ticket for a seat that was already taken. That is what the lock prevents.${missed}`;
  const moved = s.moved > 0 ? ` ${count(s.moved)} requests moved to another machine when the power went, and nobody paid twice.` : '';
  if (s.sold < SEATS) return `Only ${count(s.sold)} seats were sold before people left.${missed}${moved}`;
  const base = lock ? `${count(buyers)} people, ${SEATS} seats, and every seat sold exactly once.` : 'No seat was sold twice this time, but only by luck.';
  return `${base}${moved}${missed}`;
}

export function createControlRoom(centre: Centre | null): ControlRoom {
  const buyers = byId('buyers', HTMLInputElement), out = byId('buyersOut', HTMLOutputElement), lock = byId('lock', HTMLInputElement);
  const start = byId('start', HTMLButtonElement), row = byId('servers', HTMLElement), says = byId('verdict', HTMLElement);
  const field = { sold: byId('sold', HTMLElement), double: byId('double', HTMLElement), gaveUp: byId('gaveUp', HTMLElement), wait: byId('wait', HTMLElement) };
  const map = byId('map', HTMLCanvasElement), pen = map.getContext('2d');
  const power = Array.from({ length: SERVERS }, (_, i) => i < 4);
  let sale: Sale | null = null, budget = 0, seed = 1, locked = true, crowd = 0;

  const buttons = power.map((_, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = String(i + 1);
    b.addEventListener('click', () => toggle(i));
    row.append(b);
    return b;
  });
  const showPower = (i: number): void => {
    const on = power[i] ?? false;
    buttons[i]?.setAttribute('aria-pressed', String(on));
    buttons[i]?.setAttribute('aria-label', `Machine ${i + 1}, ${on ? 'running' : 'off'}`);
    centre?.setPower(i, on);
  };
  const toggle = (i: number): void => {
    power[i] = !power[i];
    showPower(i);
    sale?.setPower(i, power[i] ?? false);
  };
  power.forEach((_, i) => showPower(i));
  buyers.addEventListener('input', () => { out.textContent = count(buyers.valueAsNumber); });

  const drawMap = (tickets: Uint8Array): void => {
    if (!pen) return;
    pen.clearRect(0, 0, 800, 100);
    tickets.forEach((n, i) => {
      pen.fillStyle = n === 0 ? '#6b2c42' : n === 1 ? '#ffc62e' : '#ff5a48';
      pen.fillRect((i % 40) * 20 + 1.5, Math.floor(i / 40) * 20 + 1.5, 17, 17);
    });
  };
  drawMap(new Uint8Array(SEATS));

  const show = (s: SaleStats): void => {
    field.sold.textContent = count(s.sold);
    field.double.textContent = count(s.double);
    field.gaveUp.textContent = count(s.gaveUp);
    field.wait.textContent = `${(s.p95 / 1000).toFixed(1)} s`;
    field.double.classList.toggle('bad', s.double > 0);
    field.gaveUp.classList.toggle('bad', s.gaveUp > 0);
  };

  start.addEventListener('click', () => {
    centre?.clear();
    locked = lock.checked; crowd = buyers.valueAsNumber; budget = 0;
    sale = new Sale({ buyers: crowd, seats: SEATS, servers: SERVERS, lock: locked, seed: seed++ }, (event) => {
      if (event.type === 'assigned') centre?.send('in', event.server);
      if (event.type === 'done') centre?.send(event.outcome, event.server);
    });
    power.forEach((on, i) => { if (!on) sale?.setPower(i, false); });
    start.textContent = 'Start again';
    says.textContent = 'The doors are open. Try cutting the power to a machine now.';
  });

  return {
    toggle,
    tick: (dt) => {
      if (!sale) return;
      budget += dt * 1000 * SLOW;
      const step = Math.floor(budget);
      budget -= step;
      sale.advance(step);
      const s = sale.stats;
      show(s);
      drawMap(sale.tickets);
      centre?.setQueue(s.waiting);
      if (!s.finished) return;
      says.textContent = verdict(s, crowd, locked, power.filter(Boolean).length);
      start.textContent = 'Open another sale';
      sale = null;
    },
  };
}
