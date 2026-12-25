import { LEGS, legAt, msAt, span } from '../story';
import { byId } from './dom';

export function createHud(): (f: number) => void {
  const bar = byId('legs', HTMLElement), ms = byId('ms', HTMLElement), place = byId('place', HTMLElement);
  const cells = LEGS.map((leg) => {
    const cell = document.createElement('div'), fill = document.createElement('i');
    // Width follows time, with a floor so that even the 1 ms leg can be seen.
    cell.style.flex = `${leg.ms + 8} 1 0`;
    cell.append(fill, leg.name);
    bar.append(cell);
    return { cell, fill, leg };
  });
  let last = '';
  return (f) => {
    const now = legAt(f), text = String(Math.round(msAt(f)));
    const key = `${now}|${text}|${f.toFixed(3)}`;
    if (key === last) return;
    last = key;
    ms.textContent = text;
    place.textContent = LEGS[now]?.name ?? '';
    cells.forEach(({ cell, fill, leg }, i) => {
      cell.classList.toggle('on', i === now);
      fill.style.setProperty('--p', `${span(f, leg.from, leg.to) * 100}%`);
    });
  };
}
