import { describe, expect, it, vi } from "vitest";
import { silencesInPiece, uploadProgress, wholePieceSegment } from "../src/providers/common.js";

// A piece that covers 10 s to 40 s of the recording.
const piece = { extractStartSec: 10, extractDurSec: 30 };

describe("silencesInPiece", () => {
  it("moves a silence inside the piece onto the piece's own clock", () => {
    expect(silencesInPiece([{ startSec: 15, endSec: 18 }], piece)).toEqual([{ startSec: 5, endSec: 8 }]);
  });

  it("cuts a silence that crosses either edge of the piece", () => {
    const silences = [
      { startSec: 8, endSec: 12 },
      { startSec: 38, endSec: 45 },
    ];
    expect(silencesInPiece(silences, piece)).toEqual([
      { startSec: 0, endSec: 2 },
      { startSec: 28, endSec: 30 },
    ]);
  });

  it("drops silences outside the piece, including ones that only touch an edge", () => {
    const silences = [
      { startSec: 2, endSec: 5 },
      { startSec: 5, endSec: 10 },
      { startSec: 40, endSec: 42 },
      { startSec: 50, endSec: 55 },
    ];
    expect(silencesInPiece(silences, piece)).toEqual([]);
  });

  it("turns a silence longer than the piece into the whole piece", () => {
    expect(silencesInPiece([{ startSec: 0, endSec: 100 }], piece)).toEqual([{ startSec: 0, endSec: 30 }]);
  });
});

describe("wholePieceSegment", () => {
  it("returns nothing for empty or blank text", () => {
    expect(wholePieceSegment("", 10)).toEqual([]);
    expect(wholePieceSegment("   \n ", 10)).toEqual([]);
  });

  it("covers the whole piece when there are no silences", () => {
    expect(wholePieceSegment("  hello there  ", 10)).toEqual([{ start: 0, end: 10, text: "hello there" }]);
  });

  it("skips silence at the start and end of the piece", () => {
    const silences = [
      { startSec: 0, endSec: 2 },
      { startSec: 8, endSec: 10 },
    ];
    expect(wholePieceSegment("hello", 10, silences)).toEqual([{ start: 2, end: 8, text: "hello" }]);
  });

  it("keeps a silence in the middle inside the segment", () => {
    expect(wholePieceSegment("hello", 10, [{ startSec: 4, endSec: 6 }])).toEqual([{ start: 0, end: 10, text: "hello" }]);
  });

  it("gives a zero-length segment, never a backwards one, when the whole piece is silent", () => {
    expect(wholePieceSegment("hello", 10, [{ startSec: 0, endSec: 10 }])).toEqual([{ start: 10, end: 10, text: "hello" }]);
  });
});

describe("uploadProgress", () => {
  it("returns undefined when nobody is listening", () => {
    expect(uploadProgress(undefined, 0.9)).toBeUndefined();
  });

  it("scales the bytes sent to [0, maxFraction]", () => {
    const onProgress = vi.fn();
    const report = uploadProgress(onProgress, 0.5)!;
    report(0, 200);
    report(100, 200);
    report(200, 200);
    expect(onProgress.mock.calls.map(([f]) => f)).toEqual([0, 0.25, 0.5]);
  });

  it("never goes past maxFraction when more bytes are reported than the total", () => {
    const onProgress = vi.fn();
    uploadProgress(onProgress, 0.5)!(300, 200);
    expect(onProgress).toHaveBeenCalledWith(0.5);
  });

  it("never goes backwards when an upload restarts after a retry", () => {
    const onProgress = vi.fn();
    const report = uploadProgress(onProgress, 1)!;
    report(50, 100);
    report(10, 100);
    report(50, 100);
    report(80, 100);
    expect(onProgress.mock.calls.map(([f]) => f)).toEqual([0.5, 0.8]);
  });

  it("ignores a total of 0 instead of dividing by it", () => {
    const onProgress = vi.fn();
    uploadProgress(onProgress, 1)!(5, 0);
    expect(onProgress).not.toHaveBeenCalled();
  });
});
