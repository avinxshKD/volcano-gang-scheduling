// Where everything sits in each shot, in pixels of the 1080 square.

import { JOBS, STALL } from '../look';
import { DECK, SLOT_STEP, slotPosition } from './ship';
import { CENTRE, SAFE_LEFT, SAFE_RIGHT } from './text';
import { TOKEN } from './token';
import type { Point, TextLine } from './types';

/** Everything about a line of text but its words. */
export type LineStyle = Omit<TextLine, 'text'>;

const centred = (role: TextLine['role'], size: number, y: number, color?: string): LineStyle => ({ role, size, x: CENTRE, y, color, align: 'center' });

/** The two ships' x. Their four berths then span the text-safe column exactly. */
export const SHIP_X = [50, 560];
export const BERTHS_PER_SHIP = 2;

const ROW_STEP = DECK;
const CREW_WIDTH = SLOT_STEP + TOKEN.width;
const ROW_WIDTH = 3 * SLOT_STEP + TOKEN.width;
const LEFT_CREW = SAFE_LEFT;
const RIGHT_CREW = SAFE_RIGHT - CREW_WIDTH;

/** Top left corners of a crew of four standing two by two, the block's top left at (x, y). */
function crewBlock(x: number, y: number): Point[] {
  return [0, 1, 2, 3].map((i) => ({ x: x + (i % 2) * SLOT_STEP, y: y + Math.floor(i / 2) * ROW_STEP }));
}

/** Top left corners of a crew of four standing in one row that starts at (x, y). */
function crewRow(x: number, y: number): Point[] {
  return [0, 1, 2, 3].map((i) => ({ x: x + i * SLOT_STEP, y }));
}

/** The four berths of both ships, left to right, for ships whose berths are at `shipY`. */
export function berths(shipY: number): Point[] {
  return SHIP_X.flatMap((x) => Array.from({ length: BERTHS_PER_SHIP }, (_, slot) => slotPosition({ x, y: shipY }, slot)));
}

/** Shot 1: every GPU is taken and nothing is training. */
export const HOOK = {
  headline: [centred('display', 120, 190), centred('display', 120, 322, STALL)],
  shipY: 480,
  quay: 860,
};

/** Shot 2: the default scheduler seats one Pod at a time. */
export const DEFAULT = {
  headerSize: 51,
  shipY: 214,
  quay: 590,
  crewLabels: [
    { role: 'mono', size: 36, x: SAFE_LEFT, y: 656 },
    { role: 'mono', size: 36, x: SAFE_RIGHT, y: 656, align: 'right' },
  ] satisfies LineStyle[],
  /** The two that are left on the dock at the end are the top row of each block. */
  crews: [crewBlock(LEFT_CREW, 678), crewBlock(RIGHT_CREW, 678)],
  caption: centred('mono', 40, 998),
  counters: [
    { x: SAFE_LEFT, y: 874 },
    { x: SAFE_RIGHT - 250, y: 874 },
  ],
  stallLine: centred('display', 76, 984, STALL),
};

/** Shot 3: the rule, said in words. */
export const TURN = {
  lines: [centred('display', 146, 310), centred('display', 146, 466), centred('display', 146, 622, JOBS[0].color)],
  rule: 716,
  term: centred('mono', 44, 810),
};

const VOLCANO_SHIP_Y = 290;
const VOLCANO_BERTHS = berths(VOLCANO_SHIP_Y);
const ROW_LEFT = CENTRE - ROW_WIDTH / 2;
/** A tag's rope runs this far above the crew it ties together. */
const TAG_ABOVE_CREW = 60;
const OPENING_CREW = 724;
/** Level with the lower row of the opening blocks, so no one waiting ever steps towards the ships. */
const WAITING_ROW = OPENING_CREW + ROW_STEP;

/** Shot 4: Volcano boards a whole PodGroup or none of it. */
export const VOLCANO = {
  headerSize: 84,
  shipY: VOLCANO_SHIP_Y,
  /** Both crews on the dock, each under its PodGroup tag. */
  opening: {
    quay: 592,
    fitNote: centred('mono', 44, 256, JOBS[0].color),
    groups: [
      { left: LEFT_CREW, right: LEFT_CREW + CREW_WIDTH, y: OPENING_CREW - TAG_ABOVE_CREW },
      { left: RIGHT_CREW, right: SAFE_RIGHT, y: OPENING_CREW - TAG_ABOVE_CREW },
    ],
    crews: [crewBlock(LEFT_CREW, OPENING_CREW), crewBlock(RIGHT_CREW, OPENING_CREW)],
  },
  /** job-a aboard and running, job-b waiting in a row on the dock. */
  boarded: {
    quay: 660,
    groups: [
      { left: VOLCANO_BERTHS[0].x, right: VOLCANO_BERTHS[3].x + TOKEN.width, y: VOLCANO_SHIP_Y - TAG_ABOVE_CREW },
      { left: ROW_LEFT, right: ROW_LEFT + ROW_WIDTH, y: WAITING_ROW - TAG_ABOVE_CREW },
    ],
    waitingCrew: crewRow(ROW_LEFT, WAITING_ROW),
    /** Sits between the quay and job-b's tag. */
    caption: centred('mono', 40, 726),
  },
};

/** Shot 5: the end card. */
export const END_CARD = {
  title: centred('display', 128, 232),
  rule: 290,
  api: centred('mono', 60, 400, JOBS[0].color),
  body: [centred('mono', 40, 520), centred('mono', 40, 576)],
  kthena: [centred('mono', 40, 696), centred('mono', 40, 752)],
  seaTop: 848,
  quay: 900,
  footer: centred('mono', 52, 990),
};
