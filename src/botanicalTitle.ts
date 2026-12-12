/**
 * The "My Idea Garden" heading, drawn letter by letter so that in every letter one stroke is a
 * leafy green stem. The rest of each letter keeps the plain, bold shape of the heading's font, so
 * the words still read at a glance.
 *
 * Letters sit on a baseline at y = 36, with capitals reaching y = 13 and lowercase letters y = 19.
 */

interface BotanicalLetter {
  width: number;
  /** The plain part of the letter, in the heading's text color. */
  ink: string;
  /** The stroke a stem replaces. */
  stem: string;
  /** Each leaf as [x, y, angle]. */
  leaves: [number, number, number][];
}

const LETTERS: Record<string, BotanicalLetter> = {
  M: {
    width: 25,
    ink: "M2 13 L12.5 29 L23 13 V36",
    stem: "M2 36 V13",
    leaves: [
      [-1, 30, -45],
      [5, 23, 45],
    ],
  },
  y: {
    width: 18,
    ink: "M2 19 L9.5 34",
    stem: "M16 19 L9.5 36 C8 40 6 42.5 2.5 42",
    leaves: [
      [16.5, 25, 55],
      [6, 39.5, -30],
    ],
  },
  I: {
    width: 10,
    ink: "M1 13 H9 M1 36 H9",
    stem: "M5 36 V13",
    leaves: [
      [2, 30, -40],
      [8, 24, 40],
      [2, 18.5, -40],
    ],
  },
  d: {
    width: 18,
    ink: "M15 23 C6.5 16.5 1.5 22.5 1.5 28 C1.5 34 6.5 39.5 15 33",
    stem: "M15 36 V12",
    leaves: [
      [18, 29, 40],
      [18, 21, 40],
      [12, 15.5, -40],
    ],
  },
  e: {
    width: 17,
    ink: "M15 28 C15 22 12 19 8.5 19 C4.5 19 2 23 2 28 C2 33 5 36.5 9 36.5 C11.5 36.5 13.5 35.5 15 33.5",
    stem: "M2.5 28 H15",
    leaves: [
      [6, 26.3, -20],
      [11.5, 29.7, 20],
    ],
  },
  a: {
    width: 16,
    ink: "M14 22.5 C5.5 16 1.5 22.5 1.5 28 C1.5 34 6.5 39.5 14 33.5",
    stem: "M14 36 V19",
    leaves: [[17, 30, 40]],
  },
  G: {
    width: 23,
    ink: "M21 17 C18 13.5 15.5 12.5 12.5 12.5 C6 12.5 2 18 2 24.5 C2 31 6 36.5 12.5 36.5 C16 36.5 19 35 21 33 V27.5",
    stem: "M21 27.5 H13",
    leaves: [[17.5, 25.6, -20]],
  },
  r: {
    width: 12,
    ink: "M2.5 25 C4.5 20.5 7 19 11 19.5",
    stem: "M2.5 36 V18.5",
    leaves: [[-0.5, 30, -40]],
  },
  n: {
    width: 17,
    ink: "M2.5 24 C4.5 20 7 19 9.5 19 C13 19 15 21 15 25 V36",
    stem: "M2.5 36 V18.5",
    leaves: [[-0.5, 30, -40]],
  },
};

const HEADING = "My Idea Garden";
const LETTER_GAP = 3;
const WORD_GAP = 9;
const HEIGHT = 46;

function leaf([x, y, angle]: [number, number, number]): string {
  return `<ellipse class="letter-leaf" cx="${x}" cy="${y}" rx="3.2" ry="1.5" transform="rotate(${angle} ${x} ${y})" />`;
}

function drawHeading(): string {
  const parts: string[] = [];
  let x = 2;
  for (const character of HEADING) {
    if (character === " ") {
      x += WORD_GAP;
      continue;
    }
    const letter = LETTERS[character];
    parts.push(
      `<g transform="translate(${x} 0)"><path class="letter-ink" d="${letter.ink}" /><path class="letter-stem" d="${letter.stem}" />${letter.leaves.map(leaf).join("")}</g>`,
    );
    x += letter.width + LETTER_GAP;
  }
  return `<svg class="botanical-title" viewBox="0 0 ${x} ${HEIGHT}" aria-hidden="true">${parts.join("")}</svg>`;
}

/** The heading as a picture; the page also carries the words as hidden text for screen readers. */
export const BOTANICAL_TITLE_SVG = drawHeading();
