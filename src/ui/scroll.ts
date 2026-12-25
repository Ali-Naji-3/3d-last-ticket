import { CHAPTERS, clamp } from '../story';

/** Seconds each chapter lasts when the film plays on its own. */
const SECONDS = [3.4, 7, 11, 7.5, 8, 10, 8] as const;
const END = 7.12;

/** Turns page scroll into film position and back, and plays the film by scrolling the page. */
export class Scroll {
  playing = false;
  private marks: number[] = [];
  private f = 0;

  constructor(private readonly sections: readonly HTMLElement[], private readonly onChange: (playing: boolean) => void) {
    if (sections.length !== CHAPTERS.length) throw new Error('Every chapter needs one section');
    this.measure();
    for (const type of ['wheel', 'touchstart', 'pointerdown'] as const) {
      addEventListener(type, (e) => { if (!(e.target instanceof Element && e.target.closest('#toggle, #play'))) this.stop(); }, { passive: true });
    }
    addEventListener('keydown', (e) => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', 'Escape', 'Tab'].includes(e.key)) this.stop(); });
  }

  measure(): void {
    // A chapter begins when its caption is about to arrive, a little before it reaches the top.
    this.marks = this.sections.map((s, i) => (i === 0 ? 0 : s.offsetTop - innerHeight * 0.55));
    const last = this.sections.at(-1);
    this.marks.push(last ? last.offsetTop + last.offsetHeight : 0);
  }

  get position(): number {
    const y = scrollY, i = Math.max(0, this.marks.findLastIndex((m) => m <= y));
    const a = this.marks[i] ?? 0, b = this.marks[i + 1];
    return b === undefined ? CHAPTERS.length : i + clamp((y - a) / (b - a));
  }

  play(): void {
    this.f = this.position >= CHAPTERS.length - 1 ? 0 : this.position;
    this.playing = true;
    this.onChange(true);
  }
  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.onChange(false);
  }

  tick(dt: number): void {
    if (!this.playing) return;
    this.f += dt / (SECONDS[Math.floor(this.f)] ?? 8);
    if (this.f >= END) { document.getElementById('control')?.scrollIntoView({ behavior: 'smooth' }); this.stop(); return; }
    const i = Math.floor(this.f), a = this.marks[i] ?? 0, b = this.marks[i + 1] ?? a;
    scrollTo({ top: a + (b - a) * (this.f - i), behavior: 'instant' });
  }
}
