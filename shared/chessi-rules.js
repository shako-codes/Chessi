const ROWS = 6;
const COLS = 5;

const initialBoard = () => {
  const board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  ["r", "n", "k", "n", "r"].forEach((type, col) => {
    board[0][col] = { type, color: "b" };
    board[ROWS - 1][col] = { type, color: "w" };
  });
  for (let col = 0; col < COLS; col++) {
    board[1][col] = { type: "p", color: "b" };
    board[ROWS - 2][col] = { type: "p", color: "w" };
  }
  return board;
};

const copyBoard = (board) => board.map((row) => row.map((piece) => piece && { ...piece }));
const inside = (row, col) => row >= 0 && row < ROWS && col >= 0 && col < COLS;

function findKing(board, color) {
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (board[row][col]?.type === "k" && board[row][col].color === color) {
        return { row, col };
      }
    }
  }
  return null;
}

function attacked(board, row, col, byColor) {
  const pawnRow = row + (byColor === "w" ? 1 : -1);
  for (const pawnCol of [col - 1, col + 1]) {
    if (inside(pawnRow, pawnCol) && board[pawnRow][pawnCol]?.color === byColor && board[pawnRow][pawnCol]?.type === "p") return true;
  }
  for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
    const piece = board[row + dr]?.[col + dc];
    if (piece?.color === byColor && piece.type === "n") return true;
  }
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const piece = board[row + dr]?.[col + dc];
      if (piece?.color === byColor && piece.type === "k") return true;
    }
  }
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    let targetRow = row + dr;
    let targetCol = col + dc;
    while (inside(targetRow, targetCol)) {
      const piece = board[targetRow][targetCol];
      if (piece) {
        if (piece.color === byColor && piece.type === "r") return true;
        break;
      }
      targetRow += dr;
      targetCol += dc;
    }
  }
  return false;
}

function inCheck(board, color) {
  const king = findKing(board, color);
  return !king || attacked(board, king.row, king.col, color === "w" ? "b" : "w");
}

function pseudoMoves(board, row, col) {
  const piece = board[row][col];
  if (!piece) return [];
  const moves = [];
  const add = (toRow, toCol) => {
    if (!inside(toRow, toCol)) return false;
    const target = board[toRow][toCol];
    if (target?.color === piece.color || target?.type === "k") return false;
    moves.push({ from: { row, col }, to: { row: toRow, col: toCol } });
    return !target;
  };

  if (piece.type === "p") {
    const direction = piece.color === "w" ? -1 : 1;
    const forwardRow = row + direction;
    if (inside(forwardRow, col) && !board[forwardRow][col]) {
      add(forwardRow, col);
    }
    for (const dc of [-1, 1]) {
      const target = board[forwardRow]?.[col + dc];
      if (inside(forwardRow, col + dc) && target && target.color !== piece.color && target.type !== "k") {
        moves.push({ from: { row, col }, to: { row: forwardRow, col: col + dc } });
      }
    }
  } else if (piece.type === "n") {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) add(row + dr, col + dc);
  } else if (piece.type === "k") {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr !== 0 || dc !== 0) add(row + dr, col + dc);
      }
    }
  } else if (piece.type === "r") {
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      let targetRow = row + dr;
      let targetCol = col + dc;
      while (inside(targetRow, targetCol)) {
        if (!add(targetRow, targetCol)) break;
        targetRow += dr;
        targetCol += dc;
      }
    }
  }
  return moves;
}

function legalMoves(board, color) {
  const result = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (board[row][col]?.color !== color) continue;
      for (const move of pseudoMoves(board, row, col)) {
        const next = copyBoard(board);
        next[move.to.row][move.to.col] = next[move.from.row][move.from.col];
        next[move.from.row][move.from.col] = null;
        if (!inCheck(next, color)) result.push(move);
      }
    }
  }
  return result;
}

function positionName({ row, col }) {
  return `${String.fromCharCode(65 + col)}${ROWS - row}`;
}

function positionKey(board, turn) {
  const contents = board.map((row) =>
    row.map((piece) => piece ? `${piece.color}${piece.type}` : "--").join(","),
  ).join("/");
  return `${turn}:${contents}`;
}

export function createChessiGame() {
  const board = initialBoard();
  const initialKey = positionKey(board, "w");
  return {
    board,
    turn: "w",
    history: [],
    positions: [copyBoard(board)],
    positionCounts: new Map([[initialKey, 1]]),
    halfmoveClock: 0,
    lastMove: null,
    over: false,
    result: null,
  };
}

export function chessiLegalMoves(game, square) {
  const [col, row] = [square.charCodeAt(0) - 65, ROWS - Number(square[1])];
  const piece = game.board[row]?.[col];
  if (!piece || piece.color !== game.turn) return [];
  return legalMoves(game.board, game.turn).filter((move) => move.from.row === row && move.from.col === col);
}

export function makeChessiMove(game, from, to, promotion) {
  if (game.over) return { ok: false };
  const fromCol = from.charCodeAt(0) - 65;
  const fromRow = ROWS - Number(from[1]);
  const toCol = to.charCodeAt(0) - 65;
  const toRow = ROWS - Number(to[1]);
  const move = legalMoves(game.board, game.turn).find(
    (candidate) => candidate.from.row === fromRow && candidate.from.col === fromCol && candidate.to.row === toRow && candidate.to.col === toCol,
  );
  if (!move) return { ok: false };
  const moving = game.board[fromRow][fromCol];
  const captured = game.board[toRow][toCol];
  const promote = moving.type === "p" && (toRow === 0 || toRow === ROWS - 1);
  if (promote && !["r", "n"].includes(promotion)) return { ok: false, promotionRequired: true };
  game.halfmoveClock = moving.type === "p" || captured ? 0 : game.halfmoveClock + 1;
  game.board[fromRow][fromCol] = null;
  game.board[toRow][toCol] = promote ? { type: promotion, color: moving.color } : moving;
  game.lastMove = { from, to };
  const captureMark = captured ? "x" : "-";
  game.history.push({
    color: moving.color,
    notation: `${moving.type.toUpperCase()}${positionName(move.from)}${captureMark}${positionName(move.to)}${promote ? `=${promotion.toUpperCase()}` : ""}`,
  });
  game.positions.push(copyBoard(game.board));
  game.turn = game.turn === "w" ? "b" : "w";
  const key = positionKey(game.board, game.turn);
  const repetitions = (game.positionCounts.get(key) ?? 0) + 1;
  game.positionCounts.set(key, repetitions);
  const check = inCheck(game.board, game.turn);
  if (legalMoves(game.board, game.turn).length === 0) {
    game.over = true;
    game.result = check ? (moving.color === "w" ? "White wins by checkmate" : "Black wins by checkmate") : "Draw by stalemate";
  } else if (repetitions >= 3) {
    game.over = true;
    game.result = "Draw by threefold repetition";
  } else if (game.halfmoveClock >= 100) {
    game.over = true;
    game.result = "Draw by the 50-move rule";
  }
  return { ok: true };
}

export function chessiStatus(game) {
  const check = inCheck(game.board, game.turn);
  if (game.over) return game.result;
  return check ? `${game.turn === "w" ? "White" : "Black"} is in check` : `${game.turn === "w" ? "White" : "Black"} to move`;
}

export function chessiCheckSquare(game) {
  if (!inCheck(game.board, game.turn)) return null;
  const king = findKing(game.board, game.turn);
  return king ? positionName(king) : null;
}

export function getChessiDimensions() {
  return { rows: ROWS, cols: COLS };
}

export function getChessiColor(piece) {
  return piece?.color === "w" ? "white" : "black";
}
