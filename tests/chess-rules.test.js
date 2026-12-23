import assert from "node:assert/strict";
import test from "node:test";
import { Chess } from "chess.js";

test("supports legal castling and moves the rook", () => {
  const game = new Chess("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  const move = game.move({ from: "e1", to: "g1" });
  assert.equal(move.san, "O-O");
  assert.equal(game.get("g1").type, "k");
  assert.equal(game.get("f1").type, "r");
});

test("supports en passant and removes the captured pawn", () => {
  const game = new Chess("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
  const move = game.move({ from: "e5", to: "d6" });
  assert.equal(move.flags.includes("e"), true);
  assert.equal(game.get("d5"), undefined);
  assert.equal(game.get("d6").type, "p");
});

test("supports underpromotion", () => {
  const game = new Chess("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
  game.move({ from: "a7", to: "a8", promotion: "n" });
  assert.equal(game.get("a8").type, "n");
});

test("detects checkmate and stalemate", () => {
  const checkmate = new Chess();
  for (const [from, to] of [["f2", "f3"], ["e7", "e5"], ["g2", "g4"], ["d8", "h4"]]) {
    checkmate.move({ from, to });
  }
  assert.equal(checkmate.isCheckmate(), true);

  const stalemate = new Chess("7k/5K2/6Q1/8/8/8/8/8 b - - 0 1");
  assert.equal(stalemate.isStalemate(), true);
});

test("detects threefold repetition and the fifty-move draw", () => {
  const repetition = new Chess();
  const cycle = [["g1", "f3"], ["g8", "f6"], ["f3", "g1"], ["f6", "g8"]];
  for (let count = 0; count < 2; count++) {
    for (const [from, to] of cycle) repetition.move({ from, to });
  }
  assert.equal(repetition.isThreefoldRepetition(), true);

  const fiftyMove = new Chess("4k2r/8/8/8/8/8/8/R3K3 w - - 100 51");
  assert.equal(fiftyMove.isDraw(), true);
});
