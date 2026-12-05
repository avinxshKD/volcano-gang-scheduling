import { drawHarbour } from '../art/harbour';
import { SHIP_X, VOLCANO } from '../art/layout';
import { drawPodGroup } from '../art/podGroup';
import { waterline } from '../art/ship';
import { drawHeader } from '../art/text';
import { drawToken } from '../art/token';
import type { Phase, PodGroupProps, Point } from '../art/types';
import type { Job } from '../look';
import { mix } from '../timeline/timeline';
import type { SceneFrame } from './scene';
import { JOB_A, JOB_B, between, drawGangways, drawShips, drift, leavingLine, line, setIn, shipLine, walkTogether, type Route, type Walk } from './staging';

const { opening, boarded } = VOLCANO;
/** How far the ships pull away from the dock when a job is training. */
const SAIL_DISTANCE = 20;
/** The rope of a crew that is aboard runs this far above the berths. */
const ROPE_ABOVE_BERTHS = VOLCANO.shipY - boarded.groups[0].y;
/** How far above the quay a leaving chip's lower edge is when it has gone. */
const LEAVE_CLEARANCE = 6;
/** The part of its way down that a leaving chip has walked when it starts to shrink away. */
const LEAVE_FROM = 0.6;
/** A tag on the dock has faded out by the time its crew is this far into boarding. */
const TAG_GONE_BY = 0.25;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const ships = SHIP_X.map((_, ship) => ship);

type Span = Pick<PodGroupProps, 'left' | 'right' | 'y'>;

/** A PodGroup's rope and tag at `strength` from 0 to 1, with a phase stamp if it has one. */
function drawGroup(context: CanvasRenderingContext2D, job: Job, span: Span, strength: number, phase?: Phase, stamp?: number): void {
  if (strength <= 0) return;
  context.save();
  context.globalAlpha = Math.min(1, strength);
  drawPodGroup(context, { ...span, job, minMember: 4, phase, stamp });
  context.restore();
}

/** A crew on its way from the dock to its berths: Pending until it is seated, then Running. */
function drawBoarding(context: CanvasRenderingContext2D, job: Job, lines: Route[][], state: { created: number; walk: Walk; seated: number }): void {
  for (const { place, compact } of walkTogether(lines, state.walk).flat()) {
    if (state.walk(0) >= 1) drawToken(context, { ...place, job, state: 'running', stamp: state.seated, compact });
    else drawToken(context, { ...place, job, state: 'pending', materialize: state.created, compact });
  }
}

/**
 * A finished crew going down the gangways. Each token's word goes as it folds, and each chip
 * shrinks away before it reaches the quay, so it never crosses the group waiting there.
 */
function drawLeaving(context: CanvasRenderingContext2D, shipY: number, quay: number, walk: Walk): void {
  const lines = ships.map((ship) => leavingLine(ship, shipY, quay, LEAVE_CLEARANCE));
  for (const { place, compact, walked } of walkTogether(lines, walk, false).flat()) {
    const leave = clamp01((walked - LEAVE_FROM) / (1 - LEAVE_FROM));
    drawToken(context, { ...place, job: JOB_A, state: compact < 1 ? 'running' : 'finished', compact, leave });
  }
}

/**
 * Where job-b's outlines stand as they make room, left to right along the waiting row: the lower
 * row slides along to the left end, then the upper row steps down into the right end.
 */
function waitingPlaces(slid: number, gathered: number): Point[] {
  const [upperLeft, upperRight, lowerLeft, lowerRight] = opening.crews[1];
  const row = boarded.waitingCrew;
  return [between(lowerLeft, row[0], slid), between(lowerRight, row[1], slid), between(upperLeft, row[2], gathered), between(upperRight, row[3], gathered)];
}

export function drawVolcano({ context, at }: SceneFrame): void {
  const cue = (name: string) => at.cue(`volcano.${name}`);
  const quay = mix(opening.quay, boarded.quay, cue('quay'));
  const sailing = cue('sailA') - cue('returnA') + cue('sailB');
  const shipY = VOLCANO.shipY - SAIL_DISTANCE * sailing;
  const aboard: Span = { ...boarded.groups[0], y: shipY - ROPE_ABOVE_BERTHS };

  drawHeader(context, 'Volcano scheduler', VOLCANO.headerSize);
  drawShips(context, shipY, cue('fit') > 0 && cue('boardA') <= 0 ? JOB_A : null);
  drawHarbour(context, { seaTop: waterline(VOLCANO.shipY), quay, drift: drift(at.time) });
  context.save();
  context.globalAlpha = 1 - clamp01(sailing);
  drawGangways(context, shipY, quay, false);
  context.restore();
  setIn(context, cue('fit') * (1 - cue('boardA')), () => line(context, opening.fitNote, '4 fit'));

  // job-a: created once it fits, boards as one, trains, then leaves by the gangways.
  // Each column of its block walks straight up to the quay and along to one ship.
  const boardedA = cue('boardA');
  drawGroup(context, JOB_A, opening.groups[0], 1 - boardedA / TAG_GONE_BY);
  const completed = cue('completeA');
  drawGroup(context, JOB_A, aboard, cue('tagA') * (1 - cue('untagA')), completed > 0 ? 'Completed' : 'Running', completed > 0 ? completed : cue('stampA'));
  // The crew is settled in its berths before the ships sail, and starts to fold away only after they are back.
  if (cue('sailA') <= 0) {
    const [upperLeft, upperRight, lowerLeft, lowerRight] = opening.crews[0];
    const lines = [shipLine([upperLeft, lowerLeft], 0, shipY, quay), shipLine([upperRight, lowerRight], 1, shipY, quay)];
    drawBoarding(context, JOB_A, lines, { created: cue('createA'), walk: (frames) => at.cue('volcano.boardA', frames), seated: cue('runA') });
  } else if (cue('leaveA') < 1) {
    drawLeaving(context, shipY, quay, (frames) => at.cue('volcano.leaveA', frames));
  }

  // job-b: not created, and nowhere near a gangway, until job-a has gone.
  const boardedB = cue('boardB');
  const gathered = cue('gatherB');
  const waiting: Span = {
    left: mix(opening.groups[1].left, boarded.groups[1].left, gathered),
    right: mix(opening.groups[1].right, boarded.groups[1].right, gathered),
    y: mix(opening.groups[1].y, boarded.groups[1].y, gathered),
  };
  const pending = cue('stampA');
  drawGroup(context, JOB_B, waiting, 1 - boardedB / TAG_GONE_BY, pending > 0 ? 'Pending' : undefined, pending);
  drawGroup(context, JOB_B, aboard, cue('tagB'), 'Running', cue('stampB'));
  const places = waitingPlaces(cue('slideB'), gathered);
  const linesB = [shipLine(places.slice(0, 2), 0, shipY, quay), shipLine(places.slice(2), 1, shipY, quay)];
  drawBoarding(context, JOB_B, linesB, { created: cue('createB'), walk: (frames) => at.cue('volcano.boardB', frames), seated: cue('runB') });

  setIn(context, cue('waiting') * (1 - cue('createB')), () => line(context, boarded.caption, 'waiting · 0 GPUs held'));
}
