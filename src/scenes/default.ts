import { drawCounter } from '../art/counter';
import { drawHarbour } from '../art/harbour';
import { DEFAULT } from '../art/layout';
import { waterline } from '../art/ship';
import { drawHeader } from '../art/text';
import { TOKEN, drawToken } from '../art/token';
import { JOBS } from '../look';
import type { SceneFrame } from './scene';
import { INTERLEAVED, boardingRoute, drawGangways, drawShips, drift, line, setIn, walkTogether } from './staging';

/** The top row of each crew stays on the dock; the bottom row boards. */
const STAYING = 2;
/**
 * The x of a token standing in the gap between the two crews. The top rows stand in the way of
 * the bottom rows, so those walk out along their row and up the gap.
 */
const GAP = (DEFAULT.crews[0][1].x + TOKEN.width + DEFAULT.crews[1][0].x) / 2 - TOKEN.width / 2;

/** Each crew's bottom row, the one nearer the gap first. */
const BOARDERS = DEFAULT.crews.map((crew) => crew.slice(STAYING).sort((p, q) => Math.abs(p.x - GAP) - Math.abs(q.x - GAP)));

const BOARDINGS = INTERLEAVED.map((job, berth) => {
  const crew = JOBS.indexOf(job);
  return { job, berth, from: BOARDERS[crew][Math.floor(berth / JOBS.length)], cue: berth + 1 };
});

export function drawDefault({ context, at }: SceneFrame): void {
  const shipY = DEFAULT.shipY;
  drawHeader(context, 'kube-scheduler, by default: one Pod at a time', DEFAULT.headerSize);
  drawShips(context, shipY);
  drawHarbour(context, { seaTop: waterline(DEFAULT.shipY), quay: DEFAULT.quay, drift: drift(at.time) });
  drawGangways(context, shipY, DEFAULT.quay, at.cue('default.close') >= 1);

  const counted = at.cue('default.counters');
  JOBS.forEach((job, i) => {
    line(context, DEFAULT.crewLabels[i], `${job.name} · 4 workers`);
    for (const place of DEFAULT.crews[i].slice(0, STAYING)) drawToken(context, { ...place, job, state: 'pending' });
    setIn(context, counted, () => drawCounter(context, { ...DEFAULT.counters[i], job, placed: 2, needed: 4 }));
  });

  const stalled = at.cue('default.stall');
  for (const { job, berth, from, cue } of BOARDINGS) {
    const walk = (frames: number) => at.cue(`default.board${cue}`, frames);
    const [[{ place, compact }]] = walkTogether([[boardingRoute(from, berth, shipY, DEFAULT.quay, GAP)]], walk);
    if (stalled > 0) drawToken(context, { ...place, job, state: 'stalled', stamp: stalled });
    else if (walk(0) >= 1) drawToken(context, { ...place, job, state: 'running', stamp: at.cue(`default.seat${cue}`), compact });
    else drawToken(context, { ...place, job, state: 'pending', compact });
  }

  setIn(context, at.cue('default.premise') * (1 - counted), () => line(context, DEFAULT.caption, 'each job needs all 4 to start'));
  setIn(context, at.cue('default.stallLine'), () => line(context, DEFAULT.stallLine, '4 GPUs held. 0 jobs training.'));
}
