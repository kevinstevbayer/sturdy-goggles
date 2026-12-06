export type CoreStationId = 1 | 2 | 3 | 4 | 5;
export type FoldStyle = "flat" | "envelope" | "tent" | "strip";
export type PageOrientation = "portrait" | "landscape";

export interface StationPrintSpec {
  stationId: CoreStationId;
  stationName: string;
  formatNote: string;
  cardWidthMm: number;
  cardHeightMm: number;
  orientation: PageOrientation;
  foldStyle: FoldStyle;
  /** Top flap height in mm when foldStyle === "envelope" */
  flapHeightMm?: number;
  cutMarks: boolean;
  /** Minimum gap between cards in mm (leaves room for crop marks & trim-margin T01 tag) */
  gapMm: number;
  /** Safe inner margin on A4 page in mm */
  pageMarginMm: number;
}

export const A4_DIMENSIONS_MM = {
  portrait: { width: 210, height: 297 },
  landscape: { width: 297, height: 210 }
} as const;

/**
 * TODO: Final Physical Card Sizes per Station (in millimetres).
 * Recommended defaults below are sized for crisp bilingual (English + Tamil) legibility
 * on A4 Portrait without overflowing or splitting across pages.
 * Adjusting any cardWidthMm / cardHeightMm automatically recalculates columns, rows,
 * cardsPerPage, and pagination across /hub/print-clues.
 */
export const stationPrintConfig: Record<CoreStationId, StationPrintSpec> = {
  1: {
    stationId: 1,
    stationName: "Blow In",
    formatNote: "Compact rolled/folded strip for small envelope or balloon tie-on",
    cardWidthMm: 92,
    cardHeightMm: 52,
    orientation: "portrait",
    foldStyle: "strip",
    cutMarks: true,
    gapMm: 5,
    pageMarginMm: 8
  },
  2: {
    stationId: 2,
    stationName: "Cup Line",
    formatNote: "Sturdy flat playing-card size (fits neatly under a paper cup)",
    cardWidthMm: 90,
    cardHeightMm: 64,
    orientation: "portrait",
    foldStyle: "flat",
    cutMarks: true,
    gapMm: 6,
    pageMarginMm: 9
  },
  3: {
    stationId: 3,
    stationName: "Leaking Pipe",
    formatNote: "Lamination / zip-pouch friendly strip for water station",
    cardWidthMm: 92,
    cardHeightMm: 52,
    orientation: "portrait",
    foldStyle: "strip",
    cutMarks: true,
    gapMm: 5,
    pageMarginMm: 8
  },
  4: {
    stationId: 4,
    stationName: "Half Pipe",
    formatNote: "Fold-in-half tent card (63mm front + 63mm back with center fold line)",
    cardWidthMm: 90,
    cardHeightMm: 126,
    orientation: "portrait",
    foldStyle: "tent",
    cutMarks: true,
    gapMm: 8,
    pageMarginMm: 10
  },
  5: {
    stationId: 5,
    stationName: "Heads Up (Biblical)",
    formatNote: "Fold-over sealed envelope card (30mm top flap + 96mm clue body) before Finale",
    cardWidthMm: 90,
    cardHeightMm: 126,
    orientation: "portrait",
    foldStyle: "envelope",
    flapHeightMm: 30,
    cutMarks: true,
    gapMm: 8,
    pageMarginMm: 10
  }
};

export interface ComputedSheetLayout {
  pageWidthMm: number;
  pageHeightMm: number;
  printableWidthMm: number;
  printableHeightMm: number;
  cols: number;
  rows: number;
  cardsPerPage: number;
  totalGridWidthMm: number;
  totalGridHeightMm: number;
  fitsOnPage: boolean;
}

/**
 * Dynamically computes the A4 grid columns, rows, and cardsPerPage from any StationPrintSpec.
 */
export function computeSheetLayout(spec: StationPrintSpec): ComputedSheetLayout {
  const page = A4_DIMENSIONS_MM[spec.orientation];
  const printableWidthMm = page.width - spec.pageMarginMm * 2;
  const printableHeightMm = page.height - spec.pageMarginMm * 2;

  const cols = Math.max(1, Math.floor((printableWidthMm + spec.gapMm) / (spec.cardWidthMm + spec.gapMm)));
  const rows = Math.max(1, Math.floor((printableHeightMm + spec.gapMm) / (spec.cardHeightMm + spec.gapMm)));
  const cardsPerPage = cols * rows;

  const totalGridWidthMm = cols * spec.cardWidthMm + (cols - 1) * spec.gapMm;
  const totalGridHeightMm = rows * spec.cardHeightMm + (rows - 1) * spec.gapMm;
  const fitsOnPage =
    totalGridWidthMm <= printableWidthMm + 0.01 &&
    totalGridHeightMm <= printableHeightMm + 0.01;

  return {
    pageWidthMm: page.width,
    pageHeightMm: page.height,
    printableWidthMm,
    printableHeightMm,
    cols,
    rows,
    cardsPerPage,
    totalGridWidthMm,
    totalGridHeightMm,
    fitsOnPage
  };
}

/**
 * Splits items into exact page chunks so no card ever overflows or splits across pages.
 */
export function paginateItems<T>(items: T[], cardsPerPage: number): T[][] {
  const safeSize = Math.max(1, cardsPerPage);
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    pages.push(items.slice(i, i + safeSize));
  }
  return pages;
}

/**
 * Computes human-readable sheet position (Page, Row, Col) in reading order
 * (left-to-right, top-to-bottom) for the Volunteer Key table.
 */
/**
 * Mirrors each row of a page horizontally (padding incomplete last rows with null)
 * so double-sided printing with "Flip on long edge" aligns every card back directly
 * behind its matching front card.
 */
export function mirrorPageForDuplexLongEdge<T>(pageItems: T[], cols: number): (T | null)[] {
  const safeCols = Math.max(1, cols);
  const out: (T | null)[] = [];
  for (let i = 0; i < pageItems.length; i += safeCols) {
    const row: (T | null)[] = pageItems.slice(i, i + safeCols);
    while (row.length < safeCols) {
      row.push(null);
    }
    row.reverse();
    out.push(...row);
  }
  return out;
}

export function getCardSheetPosition(
  indexZeroBased: number,
  layout: ComputedSheetLayout
): { page: number; row: number; col: number; label: string } {
  const page = Math.floor(indexZeroBased / layout.cardsPerPage) + 1;
  const idxInPage = indexZeroBased % layout.cardsPerPage;
  const row = Math.floor(idxInPage / layout.cols) + 1;
  const col = (idxInPage % layout.cols) + 1;
  return {
    page,
    row,
    col,
    label: "P" + page + " · R" + row + " C" + col
  };
}
