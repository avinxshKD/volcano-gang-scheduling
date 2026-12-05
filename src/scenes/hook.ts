import { drawHarbour } from '../art/harbour';
import { HOOK, berths } from '../art/layout';
import { waterline } from '../art/ship';
import { drawToken } from '../art/token';
import type { SceneFrame } from './scene';
import { INTERLEAVED, drawShips, drift, line, setIn } from './staging';

export function drawHook({ context, at }: SceneFrame): void {
  setIn(context, at.cue('hook.line1'), () => line(context, HOOK.headline[0], 'Every GPU is taken.'));
  setIn(context, at.cue('hook.line2'), () => line(context, HOOK.headline[1], 'Nothing is training.'));

  drawShips(context, HOOK.shipY);
  berths(HOOK.shipY).forEach((berth, i) => drawToken(context, { ...berth, job: INTERLEAVED[i], state: 'stalled' }));
  drawHarbour(context, { seaTop: waterline(HOOK.shipY), quay: HOOK.quay, drift: drift(at.time) });
}
