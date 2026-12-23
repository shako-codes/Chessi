import assert from "node:assert/strict";
import test from "node:test";
import { createChessiGame, chessiLegalMoves, makeChessiMove } from "../shared/chessi-rules.js";

test("the 5×6 Chessi start position keeps its one-step pawn rules", () => {
  const game = createChessiGame();
  const pawnMoves = chessiLegalMoves(game, "A2").map((move) => `${String.fromCharCode(65 + move.to.col)}${6 - move.to.row}`);
  assert.deepEqual(pawnMoves, ["A3"]);
  assert.equal(makeChessiMove(game, "A2", "A4").ok, false);
  assert.equal(makeChessiMove(game, "A2", "A3").ok, true);
  assert.equal(game.turn, "b");
});

test("pinned pieces cannot expose their king to a rook", () => {
  const game = createChessiGame();
  game.board = Array.from({ length: 6 }, () => Array(5).fill(null));
  game.board[5][0] = { type: "k", color: "w" };
  game.board[4][0] = { type: "r", color: "w" };
  game.board[0][0] = { type: "r", color: "b" };
  game.board[0][4] = { type: "k", color: "b" };
  const rookTargets = chessiLegalMoves(game, "A2").map((move) => `${String.fromCharCode(65 + move.to.col)}${6 - move.to.row}`);
  assert.equal(rookTargets.includes("B2"), false);
  assert.equal(rookTargets.includes("A3"), true);
});

test("Chessi supports rook and knight promotion only", () => {
  const game = createChessiGame();
  game.board = Array.from({ length: 6 }, () => Array(5).fill(null));
  game.board[5][4] = { type: "k", color: "w" };
  game.board[0][4] = { type: "k", color: "b" };
  game.board[1][0] = { type: "p", color: "w" };
  assert.equal(makeChessiMove(game, "A5", "A6").promotionRequired, true);
  assert.equal(makeChessiMove(game, "A5", "A6", "n").ok, true);
  assert.equal(game.board[0][0].type, "n");
});

test("pieces cannot capture the opposing king", () => {
  const game = createChessiGame();
  game.board = Array.from({ length: 6 }, () => Array(5).fill(null));
  game.board[5][4] = { type: "k", color: "w" };
  game.board[0][0] = { type: "k", color: "b" };
  game.board[1][0] = { type: "r", color: "w" };
  assert.equal(makeChessiMove(game, "A5", "A6").ok, false);
});

test("Chessi recognizes repetition and the fifty-move draw", () => {
  const repeated = createChessiGame();
  repeated.board = Array.from({ length: 6 }, () => Array(5).fill(null));
  repeated.board[5][0] = { type: "k", color: "w" };
  repeated.board[5][1] = { type: "r", color: "w" };
  repeated.board[0][4] = { type: "k", color: "b" };
  repeated.board[0][3] = { type: "r", color: "b" };
  const initialPosition = repeated.board.map((row) =>
    row.map((piece) => piece ? `${piece.color}${piece.type}` : "--").join(","),
  ).join("/");
  repeated.positionCounts = new Map([[`w:${initialPosition}`, 1]]);
  const cycle = [["B1", "B2"], ["D6", "D5"], ["B2", "B1"], ["D5", "D6"]];
  for (let count = 0; count < 2; count++) {
    for (const [from, to] of cycle) {
      assert.equal(makeChessiMove(repeated, from, to).ok, true);
    }
  }
  assert.equal(repeated.result, "Draw by threefold repetition");

  const fiftyMove = createChessiGame();
  fiftyMove.board = Array.from({ length: 6 }, () => Array(5).fill(null));
  fiftyMove.board[5][0] = { type: "k", color: "w" };
  fiftyMove.board[0][4] = { type: "k", color: "b" };
  fiftyMove.board[5][1] = { type: "r", color: "w" };
  fiftyMove.board[0][3] = { type: "r", color: "b" };
  fiftyMove.halfmoveClock = 99;
  assert.equal(makeChessiMove(fiftyMove, "B1", "B2").ok, true);
  assert.equal(fiftyMove.result, "Draw by the 50-move rule");
});
