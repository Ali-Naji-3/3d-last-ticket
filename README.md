# The Last Ticket

Two people tap Buy on the last ticket in the same moment. This is a 3D film about the 128 milliseconds that decide who gets it: from the phone to a radio mast, under an ocean, through a data centre and into the database, then all the way home. At the end you run the sale yourself, and you can break it.

**[Watch it live](https://3d-last-ticket.vercel.app)**

![Two phones over a city at dusk, both showing the last ticket](docs/phone.jpg)

| Under the ocean | The lock |
| --- | --- |
| ![Two tickets following a cable along the seabed](docs/ocean.jpg) | ![A glass bell over seat K14 while the other ticket bounces away](docs/seat.jpg) |

## What it covers

- **Race conditions.** Turn the seat lock off and seats sell twice. Nothing scripts that: two workers read the same open seat before either one writes.
- **Failover.** Cut the power to a machine during the sale. Its unfinished requests go back to the front of the line, and every buyer still gets exactly one answer.
- **Load.** Add buyers or remove machines until people give up waiting.
- **Latency.** Every millisecond on the clock belongs to a named leg of the trip, and a button measures your own real round trip.

## Run it

Needs Node 22.

```bash
npm install
npm run dev
```

`npm test` runs the unit tests, `npm run typecheck` the compiler, and `npm run build` writes the site to `dist/`.

## How it's put together

| Path | What it does |
| --- | --- |
| `src/story.ts` | The time budget: which leg of the trip owns which milliseconds |
| `src/sim/sale.ts` | The sale. Pure, seeded logic that never touches the page or the 3D scene |
| `src/film/` | The sets, the camera path and the route each request takes |
| `src/ui/` | Scrolling and playback, the clock, the control room, the round-trip test |
| `src/site.ts` | Your name and links for the footer |

A few decisions worth knowing:

- **One number drives the film.** Scroll position becomes a film position, and the camera, the requests, the light and the clock are all functions of it. So you can scrub backwards, and Play is just the page scrolling itself.
- **No model or photo files in the film.** Every set is geometry built in code when the page loads, merged by material and instanced to keep draw calls low.
- **The simulation is separate.** The control room plays a `Sale` and passes its events to the 3D scene. The tests run the same class without a browser.
- **Slow devices** get a lower resolution first, then lose the glow. If WebGL fails, the story and the control room still work.

The timings are typical figures for a connection that is already open, not measurements of one real system.
