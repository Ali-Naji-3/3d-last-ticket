import { TOTAL_MS } from '../story';
import { byId } from './dom';

const TRIES = 6;

/** Median time for a tiny request to this page's own server. The first try only opens the connection. */
export async function measureRoundTrip(tries = TRIES): Promise<number> {
  const times: number[] = [];
  for (let i = 0; i <= tries; i++) {
    const start = performance.now();
    const response = await fetch(`/icon.svg?trip=${Date.now()}-${i}`, { method: 'HEAD', cache: 'no-store' });
    if (!response.ok) throw new Error(`The server answered ${response.status}`);
    if (i > 0) times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  return times[Math.floor(times.length / 2)] ?? 0;
}

export function setUpPing(): void {
  const button = byId('measure', HTMLButtonElement), text = byId('pingText', HTMLElement), bar = byId('pingBar', HTMLElement), film = byId('filmBar', HTMLElement), label = byId('pingMs', HTMLElement);
  button.addEventListener('click', async () => {
    button.disabled = true;
    text.textContent = 'Sending…';
    try {
      const ms = Math.max(1, Math.round(await measureRoundTrip()));
      const longest = Math.max(ms, TOTAL_MS);
      bar.style.setProperty('--w', `${(ms / longest) * 100}%`);
      film.style.setProperty('--w', `${(TOTAL_MS / longest) * 100}%`);
      bar.classList.toggle('long', ms > longest * 0.6);
      label.textContent = `${ms} ms`;
      text.textContent = ms < TOTAL_MS
        ? 'Quicker than the film. Copies of this page sit in many cities, so yours probably came from one nearby.'
        : 'Slower than the film. A weak signal or a long route will do that.';
      button.textContent = 'Measure again';
    } catch (error) {
      console.error(error);
      text.textContent = 'The request didn’t get through. Check your connection and try again.';
    } finally {
      button.disabled = false;
    }
  });
}
