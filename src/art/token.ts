import { INK, PAPER, STALL, type Job } from '../look';
import { drawLine, lineWidth } from './text';
import { faded, pressed } from './transition';
import type { TokenProps } from './types';

/** A Pod is drawn as a boarding pass: the job letter on the stub, the Pod phase on the body. */
export const TOKEN = { width: 208, height: 132, gap: 10, stub: 44 };
/** A token on the move is folded down to its stub, narrow enough for a gangway. */
export const CHIP = { width: 64, height: 76 };

const CORNER = 12;
/** How much of the body's width the dashed outline on the right and the stub line on the left cover. */
const EDGE_COVER = 7;
/** Room the phase word keeps clear of those edges, on each side. */
const WORD_INSET = 4;

/** The outline of a token part of the way between the full pass and the chip. */
interface Face {
  width: number;
  height: number;
  stub: number;
  /** 1 for the full pass, 0 for the chip: how much of the body is left. */
  body: number;
}

const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;

function faceAt(compact: number): Face {
  return {
    width: mix(TOKEN.width, CHIP.width, compact),
    height: mix(TOKEN.height, CHIP.height, compact),
    stub: mix(TOKEN.stub, CHIP.width, compact),
    body: 1 - compact,
  };
}

const jobLetter = (job: Job) => job.name.slice(-1).toUpperCase();

function stubLine(context: CanvasRenderingContext2D, face: Face, color: string, lineWidth: number, dash: number[]): void {
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  context.setLineDash(dash);
  context.beginPath();
  context.moveTo(face.stub, 12);
  context.lineTo(face.stub, face.height - 12);
  context.stroke();
  context.setLineDash([]);
}

function letter(context: CanvasRenderingContext2D, face: Face, job: Job): void {
  drawLine(context, { text: jobLetter(job), role: 'stencil', size: 58, x: face.stub / 2 + 2 * face.body, y: face.height / 2 + 21, color: job.onColor, align: 'center' });
}

/**
 * The phase word. It fades as the body narrows and is gone by the time the body could no longer
 * hold the whole word, so a folding or unfolding token never shows a cut-off word.
 */
function word(context: CanvasRenderingContext2D, face: Face, text: string, color: string): void {
  const line = { text, role: 'display', size: 40, x: (face.stub + face.width) / 2, y: face.height / 2 + 14, color, align: 'center' } as const;
  const needed = lineWidth(context, line) + EDGE_COVER + 2 * WORD_INSET;
  const full = TOKEN.width - TOKEN.stub;
  faded(context, (face.width - face.stub - needed) / (full - needed), () => drawLine(context, line));
}

/** The pending token, or at `materialize` 0 the dashed outline of a Pod not yet created. */
function pendingFace(context: CanvasRenderingContext2D, face: Face, job: Job, materialize: number, wordStrength = 1): void {
  faded(context, materialize, () => {
    context.fillStyle = PAPER;
    context.beginPath();
    context.roundRect(0, 0, face.width, face.height, CORNER);
    context.fill();
    context.fillStyle = job.color;
    context.beginPath();
    context.roundRect(0, 0, face.stub, face.height, [CORNER, CORNER * (1 - face.body), CORNER * (1 - face.body), CORNER]);
    context.fill();
  });

  context.strokeStyle = job.color;
  context.lineWidth = 5;
  context.setLineDash([14, 9]);
  context.beginPath();
  context.roundRect(2.5, 2.5, face.width - 5, face.height - 5, 10);
  context.stroke();
  context.setLineDash([]);

  faded(context, (1 - materialize) * face.body, () => stubLine(context, face, job.color, 4, [4, 8]));
  faded(context, materialize, () => {
    letter(context, face, job);
    faded(context, wordStrength, () => word(context, face, 'Pending', INK));
  });
}

/** The solid token of a Pod that is bound to a node, with its phase word if it has one. */
function solidFace(context: CanvasRenderingContext2D, face: Face, job: Job, phase?: string): void {
  context.fillStyle = job.color;
  context.beginPath();
  context.roundRect(0, 0, face.width, face.height, CORNER);
  context.fill();
  faded(context, face.body, () => stubLine(context, face, job.onColor, 3, [3, 7]));
  letter(context, face, job);
  if (phase) word(context, face, phase, job.onColor);
}

/** Draws only as much of a face as the job colour has flooded, from the stub rightwards. */
function flooded(context: CanvasRenderingContext2D, face: Face, amount: number, draw: () => void): void {
  context.save();
  context.beginPath();
  context.rect(0, 0, mix(face.stub, face.width, Math.min(1, Math.max(0, amount))), face.height);
  context.clip();
  draw();
  context.restore();
}

function stallBorder(context: CanvasRenderingContext2D, face: Face): void {
  context.strokeStyle = STALL;
  context.lineWidth = 9;
  context.beginPath();
  context.roundRect(4.5, 4.5, face.width - 9, face.height - 9, 8);
  context.stroke();
}

/**
 * One Pod. (x, y) is the top left corner of the full pass; a folded token stays centred on the
 * middle of that pass.
 */
export function drawToken(context: CanvasRenderingContext2D, { x, y, job, state, materialize = 1, stamp = 1, compact = 0, leave = 0 }: TokenProps): void {
  if (leave >= 1) return;
  const face = faceAt(compact);
  const centre = { x: face.width / 2, y: face.height / 2 };
  context.save();
  context.translate(x + TOKEN.width / 2, y + TOKEN.height / 2);
  context.scale(1 - leave, 1 - leave);
  context.translate(-centre.x, -centre.y);
  if (state === 'pending') {
    pendingFace(context, face, job, materialize);
  } else if (state === 'running') {
    // The old word clears ahead of the flood so the two never read as one mangled word.
    if (stamp < 1) pendingFace(context, face, job, 1, 1 - stamp / 0.15);
    flooded(context, face, stamp, () => solidFace(context, face, job, 'Running'));
  } else if (state === 'stalled') {
    solidFace(context, face, job, 'Running');
    pressed(context, centre.x, centre.y, stamp, () => stallBorder(context, face));
  } else {
    solidFace(context, face, job);
  }
  context.restore();
}
