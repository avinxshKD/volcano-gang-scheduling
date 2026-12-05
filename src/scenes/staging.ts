// Motion shared by the shots: how things move between the places the artwork's layout gives them.

import { drawGangway, gangwayPath } from '../art/gangway';
import { BERTHS_PER_SHIP, SHIP_X, berths, type LineStyle } from '../art/layout';
import { drawShip } from '../art/ship';
import { drawLine } from '../art/text';
import { CHIP, TOKEN } from '../art/token';
import type { Point } from '../art/types';
import { JOBS, type Job } from '../look';
import { mix } from '../timeline/timeline';

export const [JOB_A, JOB_B] = JOBS;
/** The order the default scheduler seats the two crews in: one Pod at a time, alternating jobs. */
export const INTERLEAVED = [JOB_A, JOB_B, JOB_A, JOB_B];

/** Pixels per second the waves travel. */
const DRIFT = 24;

export const drift = (time: number) => time * DRIFT;

export function drawShips(context: CanvasRenderingContext2D, y: number, lit: Job | null = null): void {
  SHIP_X.forEach((x, i) => drawShip(context, { x, y, name: `Node ${i + 1}`, berths: Array<Job | null>(BERTHS_PER_SHIP).fill(lit) }));
}

export function drawGangways(context: CanvasRenderingContext2D, y: number, quay: number, closed: boolean): void {
  for (const x of SHIP_X) drawGangway(context, { ship: { x, y }, quay, closed });
}

export function line(context: CanvasRenderingContext2D, style: LineStyle, text: string): void {
  drawLine(context, { ...style, text });
}

/** Fades in whatever `draw` draws, in place, as `amount` goes from 0 to 1. */
export function setIn(context: CanvasRenderingContext2D, amount: number, draw: () => void): void {
  if (amount <= 0) return;
  context.save();
  context.globalAlpha *= Math.min(1, amount);
  draw();
  context.restore();
}

export function between(from: Point, to: Point, amount: number): Point {
  return { x: mix(from.x, to.x, amount), y: mix(from.y, to.y, amount) };
}

/** The top left corner of a token whose middle is at `point`. */
const centredOn = (point: Point): Point => ({ x: point.x - TOKEN.width / 2, y: point.y - TOKEN.height / 2 });

/** A token's way as corners to walk between, and which of its legs is the gangway. */
export interface Route {
  points: Point[];
  gangway: number;
}

/** Chips step off the gangway with this gap above them to the berths. */
const BELOW_BERTHS = 4;

/**
 * The places a chip passes between the quay and a berth, as top left corners like berths: `low`
 * on the plank with its lower edge `above` the quay; `high` on the plank, just below the berths;
 * and `door`, still below the berths but inside the berth's own width, from where it turns into
 * it. The plank's head lands under the edge of a berth, so a chip that went up to it would
 * brush the token in the neighbouring berth.
 */
function gangwayStops(berth: number, shipY: number, quay: number, above: number): { low: Point; high: Point; door: Point } {
  const ship = { x: SHIP_X[Math.floor(berth / BERTHS_PER_SHIP)], y: shipY };
  const { foot, head } = gangwayPath(ship, quay);
  const onPlank = (y: number) => between(foot, head, (foot.y - y) / (foot.y - head.y));
  const seat = berths(shipY)[berth];
  const highY = seat.y + TOKEN.height + BELOW_BERTHS + CHIP.height / 2;
  const high = onPlank(highY);
  const doorX = Math.min(Math.max(high.x, seat.x + CHIP.width / 2), seat.x + TOKEN.width - CHIP.width / 2);
  return { low: centredOn(onPlank(quay - above - CHIP.height / 2)), high: centredOn(high), door: centredOn({ x: doorX, y: highY }) };
}

const samePlace = (p: Point, q: Point) => p.x === q.x && p.y === q.y;
const withoutRepeats = (corners: Point[]) => corners.filter((point, i) => i === corners.length - 1 || !samePlace(point, corners[i + 1]));

/**
 * A token's way from the dock to a berth. It goes up the dock at `column` (its own, unless that
 * is blocked) to the quay edge, along the edge to the gangway of the berth's ship, and up it.
 * Chips walk the edge with their lower edge on it, so they keep clear of everything on the dock.
 */
export function boardingRoute(from: Point, berth: number, shipY: number, quay: number, column = from.x): Route {
  const { low, high, door } = gangwayStops(berth, shipY, quay, 0);
  const points = withoutRepeats([from, { x: column, y: from.y }, { x: column, y: low.y }, low, high, door, berths(shipY)[berth]]);
  return { points, gangway: points.indexOf(low) };
}

/** A token's way from its berth down the gangway, to a point `clearance` above the quay. */
function leavingRoute(berth: number, shipY: number, quay: number, clearance: number): Route {
  const { low, high, door } = gangwayStops(berth, shipY, quay, clearance);
  const points = withoutRepeats([berths(shipY)[berth], door, high, low]);
  return { points, gangway: points.indexOf(high) };
}

/** A token folds down to a chip over this much of its way off the dock or berth, and unfolds over as much. */
const FOLD_DISTANCE = 90;
/** How far apart chips on one gangway keep along their way, which is enough to stay clear round a corner too. */
const GANGWAY_SPACING = CHIP.width + CHIP.height;

export interface Step {
  place: Point;
  /** 0 to 1: how far the token is folded down to a chip. */
  compact: number;
  moving: boolean;
  /** 0 to 1: how much of its own route the token has walked. */
  walked: number;
}

function legs(route: Point[]): number[] {
  return route.slice(1).map((point, i) => Math.hypot(point.x - route[i].x, point.y - route[i].y));
}

function pointAt(route: Point[], lengths: number[], distance: number): Point {
  let remaining = distance;
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1) {
      return between(route[i], route[i + 1], lengths[i] === 0 ? 0 : Math.min(1, remaining / lengths[i]));
    }
    remaining -= lengths[i];
  }
  return route[0];
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** How far a route goes before it reaches its gangway. */
const leadOf = (route: Route) => sum(legs(route.points).slice(0, route.gangway));

/**
 * One ship's line for its gangway, from tokens standing at `froms`: the token nearest the gangway
 * goes first, and to the first of the ship's berths.
 */
export function shipLine(froms: Point[], ship: number, shipY: number, quay: number): Route[] {
  const firstBerth = ship * BERTHS_PER_SHIP;
  const lead = (from: Point) => leadOf(boardingRoute(from, firstBerth, shipY, quay));
  return [...froms].sort((p, q) => lead(p) - lead(q)).map((from, place) => boardingRoute(from, firstBerth + place, shipY, quay));
}

/** One ship's line off it, from its berths to `clearance` above the quay: the berth nearest the gangway empties first. */
export function leavingLine(ship: number, shipY: number, quay: number, clearance: number): Route[] {
  const routes = Array.from({ length: BERTHS_PER_SHIP }, (_, slot) => leavingRoute(ship * BERTHS_PER_SHIP + slot, shipY, quay, clearance));
  return routes.sort((p, q) => leadOf(p) - leadOf(q));
}

/** The token's phase word has faded out by the time it is this far folded. */
const WORD_FOLD = 0.12;
/**
 * Frames a token takes over that first part of its fold, standing still, before it sets off;
 * and over the last part of its unfold, in its berth, after it arrives. Folding as it walks, the
 * word would be gone in a frame or two.
 */
const WORD_FRAMES = 6;

/** How far a move is done, 0 to 1, `frames` from now. */
export type Walk = (frames: number) => number;

/** 1 if `happened(0)`; otherwise falls to 0 the more frames on it takes for `happened` to come true. */
function leadingUpTo(happened: (frames: number) => boolean): number {
  for (let frames = 0; frames < WORD_FRAMES; frames++) {
    if (happened(frames)) return 1 - frames / WORD_FRAMES;
  }
  return 0;
}

/**
 * Where the tokens are as a move goes on. Each line is the tokens sharing a gangway, in the
 * order they take it. Everyone walks at one speed. The first of each line sets off at once; each
 * one after waits until the one ahead has folded down and gone a chip's height on (a token still
 * folding is bigger than a chip), and if need be longer, so it reaches the gangway
 * `GANGWAY_SPACING` behind. All have arrived when the move is done. A token is a chip while on
 * the move; with `unfold` off it stays one to the end of its route.
 */
export function walkTogether(lines: Route[][], walk: Walk, unfold = true): Step[][] {
  const timed = lines.map((line) => {
    let ahead: { start: number; lead: number } | undefined;
    return line.map((route) => {
      const lengths = legs(route.points);
      const lead = leadOf(route);
      const start = ahead ? Math.max(ahead.start + FOLD_DISTANCE + CHIP.height, ahead.start + ahead.lead + GANGWAY_SPACING - lead) : 0;
      ahead = { start, lead };
      return { route, lengths, total: sum(lengths), start };
    });
  });
  const end = Math.max(...timed.flat().map(({ start, total }) => start + total));
  const clock = (frames: number) => Math.min(1, Math.max(0, walk(frames))) * end;
  const now = clock(0);
  return timed.map((line) =>
    line.map(({ route, lengths, total, start }) => {
      const distance = Math.min(total, Math.max(0, now - start));
      const folded = distance / Math.min(FOLD_DISTANCE, lengths[0]);
      const unfolded = unfold ? (total - distance) / Math.min(FOLD_DISTANCE, lengths[lengths.length - 1]) : 1;
      const setOff = leadingUpTo((frames) => clock(frames) > start);
      const unsettled = unfold ? leadingUpTo((frames) => clock(-frames - 1) < start + total) : 1;
      const compact = WORD_FOLD * Math.min(setOff, unsettled) + (1 - WORD_FOLD) * Math.min(1, folded, unfolded);
      return { place: pointAt(route.points, lengths, distance), compact, moving: distance > 0, walked: distance / total };
    }),
  );
}
