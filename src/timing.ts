import type { Scene } from './timeline/timeline';

export const FPS = 30;

/**
 * Every shot in playing order with the beats inside it, in seconds. Shots play back to back, so
 * changing a shot's `length` moves every later shot. A cue's `at` counts from the start of its
 * own shot; the comments give times on the film's clock.
 */
export const SCENES: Scene[] = [
  {
    // 0.0 to 2.0
    name: 'hook',
    length: 2.0,
    cues: {
      line1: { at: 0.2, length: 0.3, ease: 'outCubic' },
      line2: { at: 1.0, length: 0.3, ease: 'outCubic' },
    },
  },
  {
    // 2.0 to 8.0
    name: 'default',
    length: 6.0,
    cues: {
      premise: { at: 0.3, length: 0.3, ease: 'outCubic' },
      // 3.0 to 5.4: four boardings, one at a time
      board1: { at: 1.0, length: 0.55, ease: 'inOutSine' },
      board2: { at: 1.6, length: 0.55, ease: 'inOutSine' },
      board3: { at: 2.2, length: 0.55, ease: 'inOutSine' },
      board4: { at: 2.8, length: 0.55, ease: 'inOutSine' },
      seat1: { at: 1.55, length: 0.2, ease: 'outCubic' },
      seat2: { at: 2.15, length: 0.2, ease: 'outCubic' },
      seat3: { at: 2.75, length: 0.2, ease: 'outCubic' },
      seat4: { at: 3.35, length: 0.2, ease: 'outCubic' },
      close: { at: 3.6, length: 0 },
      // 6.4 to 8.0: the stall
      counters: { at: 4.4, length: 0.3, ease: 'outCubic' },
      stall: { at: 4.7, length: 0.3, ease: 'outCubic' },
      stallLine: { at: 5.0, length: 0.3, ease: 'outCubic' },
    },
  },
  {
    // 8.0 to 9.4, a straight cut to clean paper
    name: 'turn',
    length: 1.4,
    cues: {
      headline: { at: 0, length: 0.3, ease: 'outCubic' },
      small: { at: 0.4, length: 0.3, ease: 'outCubic' },
    },
  },
  {
    // 9.4 to 15.6
    name: 'volcano',
    length: 6.2,
    cues: {
      fit: { at: 1.2, length: 0.2, ease: 'outCubic' },
      // Done a few frames before the words start to fade as the crew folds to board.
      createA: { at: 1.23, length: 0.13, ease: 'outCubic' },
      // 11.0 to 12.0: job A boards while job B's outlines form a row out of its way
      boardA: { at: 1.6, length: 0.8, ease: 'inOutSine' },
      slideB: { at: 1.7, length: 0.4, ease: 'inOutCubic' },
      // Not before job A's chips are off the quay edge, which would carry them into job B's tag.
      quay: { at: 2.0, length: 0.4, ease: 'inOutCubic' },
      gatherB: { at: 2.1, length: 0.3, ease: 'inOutCubic' },
      runA: { at: 2.4, length: 0.2, ease: 'outCubic' },
      // The tag is up before its stamp comes down.
      tagA: { at: 2.4, length: 0.15, ease: 'outCubic' },
      stampA: { at: 2.5, length: 0.2, ease: 'outCubic' },
      // 12.0 to 13.0: job A trains while job B waits
      sailA: { at: 2.6, length: 0.5, ease: 'inOutSine' },
      waiting: { at: 2.7, length: 0.3, ease: 'outCubic' },
      // 13.0 to 14.0: job A finishes and leaves
      returnA: { at: 3.6, length: 0.3, ease: 'inOutSine' },
      leaveA: { at: 3.9, length: 0.6, ease: 'inOutCubic' },
      // The group is Completed only once every one of its Pods has gone.
      completeA: { at: 4.5, length: 0.2, ease: 'outCubic' },
      // 14.0 to 15.6: job B is created and boards
      createB: { at: 4.6, length: 0.16, ease: 'outCubic' },
      boardB: { at: 5.02, length: 0.53, ease: 'inOutSine' },
      // Gone before job B's tag comes up on the ships.
      untagA: { at: 5.35, length: 0.17 },
      runB: { at: 5.55, length: 0.2, ease: 'outCubic' },
      tagB: { at: 5.55, length: 0.15, ease: 'outCubic' },
      stampB: { at: 5.65, length: 0.2, ease: 'outCubic' },
      sailB: { at: 5.7, length: 0.5, ease: 'inOutSine' },
    },
  },
  {
    // 15.6 to 22.0; nothing moves after the footer has set in
    name: 'endCard',
    length: 6.4,
    cues: {
      headline: { at: 0, length: 0.25, ease: 'outCubic' },
      api: { at: 0.2, length: 0.25, ease: 'outCubic' },
      body: { at: 0.4, length: 0.25, ease: 'outCubic' },
      kthena: { at: 1.0, length: 0.25, ease: 'outCubic' },
      footer: { at: 1.2, length: 0.25, ease: 'outCubic' },
    },
  },
];
