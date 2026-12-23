import { Chess } from "chess.js";
import { io } from "socket.io-client";
import {
  createChessiGame,
  getChessiColor,
  getChessiDimensions,
  makeChessiMove,
  chessiCheckSquare,
  chessiLegalMoves,
  chessiStatus,
} from "../shared/chessi-rules.js";
import "./style.css";

const app = document.querySelector("#app");
const CHESSI_RULES = [
  "Each side starts with a king, two rooks, two knights, and five pawns.",
  "Pawns move one square forward and capture diagonally forward.",
  "Pawns cannot move two squares; there is no en passant.",
  "Castling is not allowed.",
  "Pawns promote to a rook or a knight.",
  "A king may not move into check.",
  "Capturing the opposing king is not allowed.",
  "Checkmate wins; stalemate is a draw.",
];
app.innerHTML = `
  <div class="shell">
    <header class="topbar">
      <a class="brand" href="#home" data-view="home" aria-label="Chessi home">
        <span class="brand-mark">C</span><span>CHESSI</span><span class="version">2.0</span>
      </a>
      <nav class="main-nav" aria-label="Main navigation">
        <button data-view="home" class="nav-link active">Home</button>
        <button data-view="local" class="nav-link">Play locally</button>
        <button data-view="online" class="nav-link">Online chess</button>
        <button data-view="settings" class="nav-link">Settings</button>
        <button data-view="about" class="nav-link">About</button>
      </nav>
      <span class="online-indicator"><i></i><span>Play your way</span></span>
    </header>

    <main>
      <section id="view-home" class="view home-view">
        <div class="hero-copy">
          <div class="eyebrow"><span class="eyebrow-dot"></span> A quieter kind of competition</div>
          <h1>Think ahead.<br><span>Play your move.</span></h1>
          <p>Chessi, reduced to what matters: a compact board and a few rules that change everything.</p>
          <div class="hero-actions">
            <button class="button button-primary" data-view="local">Play locally <span>↗</span></button>
            <button class="button button-secondary" data-view="online">Find an opponent <span>→</span></button>
          </div>
          <div class="hero-footnote"><span class="green-dot"></span> The original 5×6 game, now online</div>
        </div>
        <div class="hero-art" aria-hidden="true">
          <div class="art-glow"></div><div class="art-board" id="heroBoard"></div>
          <div class="art-label art-label-top"><span>01</span> THINK IN SILENCE</div>
          <div class="art-label art-label-bottom">shako.ge <span>×</span> CHESSI</div>
        </div>
        <div class="home-bottom">
          <div><span class="metric">01</span><span>Play locally</span></div>
          <div><span class="metric">02</span><span>Meet online</span></div>
          <div><span class="metric">∞</span><span>Keep learning</span></div>
          <span class="home-caption">AN INDEPENDENT CHESS PLATFORM</span>
        </div>
      </section>

      <section id="view-local" class="view play-view" hidden>
        <div class="section-heading">
          <div><span class="eyebrow">01 / LOCAL PLAY</span><h2>Play locally</h2><p>A full game, at your own pace.</p></div>
          <label class="mode-picker">Game mode
            <select id="localMode"><option value="chessi" selected>Chessi · 5×6</option><option value="standard">Standard chess · 8×8</option></select>
          </label>
        </div>
        <div class="game-layout">
          <section class="board-card">
            <div class="player-strip" id="localBlackPlayer"></div>
            <div class="board-frame"><div id="localBoard" class="chessboard" role="grid" aria-label="Local chessboard"></div></div>
            <div class="player-strip player-bottom" id="localWhitePlayer"></div>
            <div class="board-status" id="localStatus" aria-live="polite"></div>
            <div class="game-actions">
              <button class="button button-primary" id="newLocalGame">New game</button>
              <button class="button button-secondary" id="reviewLocalGame">Review moves</button>
              <div class="review-controls" id="reviewControls" hidden>
                <button class="icon-button" id="reviewPrevious" aria-label="Previous move">←</button>
                <span id="reviewPosition">Start</span>
                <button class="icon-button" id="reviewNext" aria-label="Next move">→</button>
              </div>
            </div>
          </section>
          <aside class="game-sidebar">
            <div class="sidebar-card">
              <div class="card-title"><h3>Move history</h3><span id="moveCount">0 moves</span></div>
              <div id="moveHistory" class="move-history"><p class="empty-note">Your moves will appear here.</p></div>
            </div>
            <div class="sidebar-card rules-card">
              <div class="card-title"><h3 id="rulesTitle">Chessi rules</h3><span class="green-dot"></span></div>
              <p id="rulesSummary">Five files, six ranks, no castling or en passant, and promotion to a rook or knight.</p>
              <ul id="localRules" class="rules-list"></ul>
              <button class="text-button" data-view="settings">Board settings <span>→</span></button>
            </div>
          </aside>
        </div>
      </section>

      <section id="view-online" class="view play-view" hidden>
        <div class="section-heading">
          <div><span class="eyebrow">02 / LIVE MATCHMAKING</span><h2>Online chess</h2><p>Play Chessi’s original 5×6 rules with a real opponent. No accounts needed.</p></div>
          <div id="connectionBadge" class="connection-badge"><i></i><span>Connecting</span></div>
        </div>
        <div id="onlineLobby" class="online-lobby">
          <div class="lobby-card">
            <div class="lobby-mark">♞</div>
            <span class="eyebrow">THE BOARD IS OPEN</span>
            <h3>Find your next move.</h3>
            <p>Choose a name, and we’ll find another player for a server-validated game of Chessi.</p>
            <form id="matchForm" class="match-form" novalidate>
              <label for="username">Your name</label>
              <input id="username" name="username" maxlength="20" autocomplete="nickname" aria-required="true" placeholder="e.g. Shako" />
              <button class="button button-primary button-wide" id="playOnline" type="submit">Play online <span>↗</span></button>
              <p class="form-error" id="onlineError" role="alert"></p>
            </form>
            <div class="privacy-note"><span class="green-dot"></span> Guest play · No registration</div>
          </div>
        </div>
        <div id="searchingPanel" class="search-panel" hidden>
          <div class="search-orbit"><span></span></div>
          <span class="eyebrow">MATCHMAKING</span><h3>Searching for an opponent</h3>
          <p>Stay here — we’ll start as soon as another player joins.</p>
          <button class="button button-secondary" id="cancelSearch">Cancel search</button>
        </div>
        <div id="reconnectingPanel" class="search-panel" hidden>
          <div class="search-orbit"><span></span></div>
          <span class="eyebrow">RESTORING GAME</span><h3>Reconnecting to your game</h3>
          <p>Checking your secure game session with the server.</p>
        </div>
        <div id="onlineGame" class="game-layout online-game" hidden>
          <section class="board-card">
            <div id="onlineOpponent" class="player-strip"></div>
            <div class="board-frame"><div id="onlineBoard" class="chessboard" role="grid" aria-label="Online chessboard"></div></div>
            <div id="onlineMe" class="player-strip player-bottom"></div>
            <div class="board-status" id="onlineStatus" aria-live="polite"></div>
            <div id="onlineNotice" class="inline-notice" aria-live="polite"></div>
            <div class="game-actions">
              <button class="button button-secondary" id="offerDraw">Offer draw</button>
              <button class="button button-danger" id="resignGame">Resign</button>
              <button class="button button-primary" id="findAnother" hidden>Find another game</button>
              <div id="drawResponse" class="draw-response" hidden><span>Opponent offers a draw</span><button class="button button-primary" id="acceptDraw">Accept</button><button class="button button-secondary" id="declineDraw">Decline</button></div>
            </div>
          </section>
          <aside class="game-sidebar">
            <div class="sidebar-card">
              <div class="card-title"><h3>Move history</h3><span id="onlineMoveCount">0 moves</span></div>
              <div id="onlineMoveHistory" class="move-history"><p class="empty-note">Game moves will appear here.</p></div>
            </div>
            <div class="sidebar-card rules-card"><div class="card-title"><h3>Chessi rules</h3><span class="live-pill">LIVE</span></div><p>Original 5×6 rules. Every move is validated by the server.</p><ul id="onlineRules" class="rules-list"></ul></div>
          </aside>
        </div>
      </section>

      <section id="view-settings" class="view text-view" hidden>
        <span class="eyebrow">03 / PREFERENCES</span><h2>Settings</h2><p class="lead">Make the board feel like yours.</p>
        <div class="settings-card">
          <div><h3>Board orientation</h3><p>Choose how the board is viewed during local games.</p></div>
          <select id="orientationSetting"><option value="white">White at bottom</option><option value="black">Black at bottom</option><option value="auto">Rotate with turn</option></select>
        </div>
        <div class="settings-card"><div><h3>Sound</h3><p>Move sounds are intentionally off in this release.</p></div><span class="settings-value">OFF</span></div>
        <button class="button button-secondary" data-view="local">Back to play</button>
      </section>

      <section id="view-about" class="view text-view" hidden>
        <span class="eyebrow">04 / ABOUT CHESSI</span><h2>Less noise.<br><span>More thought.</span></h2>
        <p class="lead">Chessi is an independent chess platform built around clarity, focus, and the pleasure of a well-played game.</p>
        <div class="about-grid"><div><span class="eyebrow">BUILT FOR</span><h3>shako.ge</h3><p>A personal corner of the web, brought to the chessboard.</p></div>        <div><span class="eyebrow">VERSION</span><h3>2.0.0</h3><p>Original Chessi rules, live multiplayer, and optional standard chess locally.</p></div></div>
      </section>
    </main>
    <footer><span>CHESSI <span class="footer-version">V2.0.0</span></span><span>MAKE YOUR MOVE.</span><a href="https://shako.ge" target="_blank" rel="noreferrer">shako.ge ↗</a></footer>
  </div>
  <div class="toast-region" id="toastRegion" aria-live="polite"></div>
  <div class="promotion-overlay" id="promotionOverlay" hidden><div class="promotion-card" role="dialog" aria-modal="true" aria-labelledby="promotionTitle"><span class="eyebrow">YOUR MOVE</span><h3 id="promotionTitle">Promote your pawn</h3><p>Choose a piece to continue.</p><div class="promotion-options" id="promotionOptions"></div></div></div>
`;

const views = ["home", "local", "online", "settings", "about"];
const files = "abcdefgh";
const orientation = {
  value: localStorage.getItem("chessi-orientation") || "auto",
};
const local = { mode: "chessi", chess: new Chess(), chessi: createChessiGame(), selected: null, lastMove: null, reviewIndex: null, positions: [new Chess().fen()] };
const online = {
  phase: "ready",
  username: "",
  resumeToken: "",
  gameId: "",
  state: null,
  selected: null,
  connectionStatus: "connecting",
  notice: "",
};
const socket = io({ autoConnect: true });
let currentView = "home";
let pendingPromotion = null;
let onlineMovePending = false;
let queueJoinPending = false;

const persistedSession = readOnlineSession();
if (persistedSession) {
  online.username = persistedSession.username ?? "";
  online.resumeToken = persistedSession.resumeToken ?? "";
  online.gameId = persistedSession.gameId ?? "";
}

function readOnlineSession() {
  try {
    const value = JSON.parse(localStorage.getItem("chessi-online-session") || "null");
    return value && typeof value === "object" ? value : null;
  } catch {
    localStorage.removeItem("chessi-online-session");
    return null;
  }
}

function saveOnlineSession() {
  if (!online.resumeToken) return;
  localStorage.setItem("chessi-online-session", JSON.stringify({
    username: online.username,
    resumeToken: online.resumeToken,
    gameId: online.gameId,
  }));
}

function clearOnlineSession() {
  localStorage.removeItem("chessi-online-session");
  online.resumeToken = "";
  online.gameId = "";
}

function emitAck(event, payload) {
  return new Promise((resolve) => {
    if (!socket.connected) {
      resolve({ ok: false, error: { message: "Not connected to the game server. Reconnecting…" } });
      return;
    }
    socket.timeout(5000).emit(event, payload, (error, response) => {
      resolve(error ? { ok: false, error: { message: "The server did not respond. Please try again." } } : response);
    });
  });
}

function notify(message, type = "info") {
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  document.querySelector("#toastRegion").append(toast);
  window.setTimeout(() => toast.remove(), 4200);
}

function setView(view) {
  if (!views.includes(view)) return;
  currentView = view;
  document.querySelectorAll(".view").forEach((section) => {
    section.hidden = section.id !== `view-${view}`;
  });
  document.querySelectorAll(".nav-link").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  if (view === "local") renderLocal();
  if (view === "online") renderOnline();
}

function pieceSvg(type, color, extraClass = "") {
  const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
  const label = `${color === "w" || color === "white" ? "White" : "Black"} ${names[type] || type}`;
  const side = color === "w" || color === "white" ? "white-piece" : "black-piece";
  return `<svg class="piece ${side} ${extraClass}" viewBox="0 0 64 64" role="img" aria-label="${label}"><use href="/pieces.svg#piece-${names[type] || type}"></use></svg>`;
}

function boardElements(mode) {
  const isChessi = mode === "chessi" || (mode === "online" && online.state.mode === "chessi");
  if (isChessi) {
    const board = mode === "online" ? online.state.board : local.chessi.board;
    return board.map((row, rowIndex) => row.map((piece, colIndex) => ({
      piece: piece ? { type: piece.type, color: getChessiColor(piece) } : null,
      square: `${String.fromCharCode(65 + colIndex)}${6 - rowIndex}`,
      row: rowIndex,
      col: colIndex,
    })));
  }
  const chess = mode === "online" ? new Chess(online.state.fen) : local.chess;
  return chess.board().map((row, rowIndex) => row.map((piece, colIndex) => ({
    piece: piece ? { type: piece.type, color: piece.color } : null,
    square: `${files[colIndex]}${8 - rowIndex}`,
    row: rowIndex,
    col: colIndex,
  })));
}

function renderBoard(boardElement, mode) {
  const isOnline = mode === "online";
  const isChessi = mode === "chessi" || (isOnline && online.state.mode === "chessi");
  const chessiGame = isOnline ? online.state : local.chessi;
  const dimensions = isChessi ? getChessiDimensions() : { rows: 8, cols: 8 };
  const stateBoard = boardElements(mode);
  const orientationColor = isOnline ? online.state.you.color : (isChessi ? (chessiGame.turn === "w" ? "white" : "black") : (local.chess.turn() === "w" ? "white" : "black"));
  const flip = orientation.value === "black" || (orientation.value === "auto" && orientationColor === "black");
  const selected = isOnline ? online.selected : local.selected;
  const moveTargets = new Set();
  if (selected) {
    if (isChessi) {
      chessiLegalMoves(chessiGame, selected).forEach((move) => moveTargets.add(`${String.fromCharCode(65 + move.to.col)}${6 - move.to.row}`));
    } else {
      const chess = isOnline ? new Chess(online.state.fen) : local.chess;
      chess.moves({ square: selected, verbose: true }).forEach((move) => moveTargets.add(move.to));
    }
  }

  let boardForView = stateBoard;
  let lastMove = isOnline ? online.state.lastMove : isChessi ? local.chessi.lastMove : local.lastMove;
  let checkSquare = null;
  if (isChessi) {
    if (!isOnline && local.reviewIndex !== null) {
      boardForView = local.chessi.positions[local.reviewIndex].map((row, rowIndex) => row.map((piece, colIndex) => ({
        piece: piece ? { type: piece.type, color: getChessiColor(piece) } : null,
        square: `${String.fromCharCode(65 + colIndex)}${6 - rowIndex}`,
        row: rowIndex,
        col: colIndex,
      })));
      const historyItem = local.chessi.history[local.reviewIndex - 1];
      lastMove = historyItem ? historyItem.move : null;
    }
    checkSquare = isOnline
      ? online.state.check ? chessiCheckSquare(online.state) : null
      : local.reviewIndex === null ? chessiCheckSquare(local.chessi) : null;
  } else {
    const chess = isOnline ? new Chess(online.state.fen) : local.chess;
    if (isOnline) {
      const history = chess.history({ verbose: true });
      const previous = history.at(-1);
      lastMove = previous ? { from: previous.from, to: previous.to } : null;
    } else if (local.reviewIndex !== null) {
      const reviewChess = new Chess(local.positions[local.reviewIndex]);
      boardForView = reviewChess.board().map((row, rowIndex) => row.map((piece, colIndex) => ({
        piece: piece ? { type: piece.type, color: piece.color } : null,
        square: `${files[colIndex]}${8 - rowIndex}`,
        row: rowIndex,
        col: colIndex,
      })));
      const previous = local.chess.history({ verbose: true })[local.reviewIndex - 1];
      lastMove = previous ? { from: previous.from, to: previous.to } : null;
      if (reviewChess.isCheck()) {
        const checkedKing = reviewChess.board().flat().find((piece) => piece?.type === "k" && piece.color === reviewChess.turn());
        checkSquare = checkedKing?.square ?? null;
      }
    } else if (chess.isCheck()) {
      checkSquare = chess.board().flat().find((piece) => piece?.type === "k" && piece.color === chess.turn())?.square ?? null;
    }
  }

  boardElement.replaceChildren();
  boardElement.style.gridTemplateColumns = `repeat(${dimensions.cols}, minmax(0, 1fr))`;
  boardElement.style.aspectRatio = `${dimensions.cols} / ${dimensions.rows}`;
  boardElement.classList.toggle("board-chessi", isChessi);
  const cells = [];
  for (let viewRow = 0; viewRow < dimensions.rows; viewRow++) {
    for (let viewCol = 0; viewCol < dimensions.cols; viewCol++) {
      const row = flip ? dimensions.rows - 1 - viewRow : viewRow;
      const col = flip ? dimensions.cols - 1 - viewCol : viewCol;
      const cell = boardForView[row][col];
      const square = document.createElement("button");
      square.type = "button";
      square.className = `square ${(row + col) % 2 ? "square-green" : "square-black"}`;
      square.setAttribute("role", "gridcell");
      square.setAttribute("aria-label", `${cell.square}${cell.piece ? `, ${cell.piece.color} ${cell.piece.type}` : ""}`);
      square.dataset.square = cell.square;
      if (selected === cell.square && local.reviewIndex === null) square.classList.add("is-selected");
      if (moveTargets.has(cell.square) && local.reviewIndex === null) square.classList.add(cell.piece ? "is-capture" : "is-legal");
      if (lastMove && [lastMove.from, lastMove.to].includes(cell.square)) square.classList.add("is-last-move");
      if (cell.square === checkSquare) square.classList.add("is-check");
      const displayRank = Number(cell.square.slice(1));
      const displayFile = cell.square.charCodeAt(0);
      if ((flip && viewRow === 0) || (!flip && viewRow === dimensions.rows - 1)) {
        const fileLabel = document.createElement("span");
        fileLabel.className = "coordinate coordinate-file";
        fileLabel.textContent = String.fromCharCode(displayFile).toLowerCase();
        square.append(fileLabel);
      }
      if ((flip && viewCol === dimensions.cols - 1) || (!flip && viewCol === 0)) {
        const rankLabel = document.createElement("span");
        rankLabel.className = "coordinate coordinate-rank";
        rankLabel.textContent = String(displayRank);
        square.append(rankLabel);
      }
      if (cell.piece) square.insertAdjacentHTML("beforeend", pieceSvg(cell.piece.type, cell.piece.color));
      square.addEventListener("click", () => handleBoardClick(mode, cell.square));
      cells.push(square);
    }
  }
  boardElement.append(...cells);
}

function getLocalStatus() {
  if (local.mode === "chessi") return chessiStatus(local.chessi);
  const chess = local.chess;
  if (chess.isCheckmate()) return `${chess.turn() === "w" ? "Black" : "White"} wins by checkmate`;
  if (chess.isStalemate()) return "Draw by stalemate";
  if (chess.isThreefoldRepetition()) return "Draw by threefold repetition";
  if (chess.isDrawByFiftyMoves()) return "Draw by the 50-move rule";
  if (chess.isInsufficientMaterial()) return "Draw by insufficient material";
  if (chess.isCheck()) return `${chess.turn() === "w" ? "White" : "Black"} is in check`;
  return `${chess.turn() === "w" ? "White" : "Black"} to move`;
}

function renderLocal() {
  const board = document.querySelector("#localBoard");
  if (local.mode === "chessi") {
    renderBoard(board, "chessi");
    document.querySelector("#localStatus").textContent = local.reviewIndex === null ? chessiStatus(local.chessi) : `Reviewing move ${local.reviewIndex} of ${local.chessi.history.length}`;
    document.querySelector("#localBlackPlayer").innerHTML = playerBadge("Black", "black", local.chessi.turn === "b");
    document.querySelector("#localWhitePlayer").innerHTML = playerBadge("White", "white", local.chessi.turn === "w");
  } else {
    renderBoard(board, "standard");
    document.querySelector("#localStatus").textContent = local.reviewIndex === null ? getLocalStatus() : `Reviewing move ${local.reviewIndex} of ${local.chess.history().length}`;
    document.querySelector("#localBlackPlayer").innerHTML = playerBadge("Black", "black", local.chess.turn() === "b");
    document.querySelector("#localWhitePlayer").innerHTML = playerBadge("White", "white", local.chess.turn() === "w");
  }
  document.querySelector("#rulesTitle").textContent = local.mode === "chessi" ? "Chessi rules" : "Standard chess";
  document.querySelector("#rulesSummary").textContent = local.mode === "chessi"
    ? "5×6 board · No two-square pawn moves, en passant, or castling · Promote to a rook or knight."
    : "Classical chess rules, including castling, en passant, and all four promotion choices.";
  const rulesList = document.querySelector("#localRules");
  rulesList.hidden = local.mode !== "chessi";
  rulesList.innerHTML = local.mode === "chessi"
    ? CHESSI_RULES.map((rule) => `<li>${rule}</li>`).join("")
    : "";
  updateMoveHistory();
}

function playerBadge(label, color, active) {
  return `<div class="player-name"><span class="player-disc ${color}">${color === "white" ? "W" : "B"}</span><strong>${label}</strong><span class="local-label">LOCAL</span></div><span class="turn-indicator ${active ? "turn-active" : ""}">${active ? "TO MOVE" : ""}</span>`;
}

function updateMoveHistory() {
  const container = document.querySelector("#moveHistory");
  let moves;
  if (local.mode === "chessi") moves = local.chessi.history.map((item) => item.notation);
  else moves = local.chess.history();
  document.querySelector("#moveCount").textContent = `${moves.length} ${moves.length === 1 ? "move" : "moves"}`;
  container.replaceChildren();
  if (!moves.length) {
    container.innerHTML = '<p class="empty-note">Your moves will appear here.</p>';
  } else {
    for (let i = 0; i < moves.length; i += 2) {
      const row = document.createElement("div");
      row.className = "move-row";
      row.innerHTML = `<span class="move-number">${String(Math.floor(i / 2) + 1).padStart(2, "0")}</span><button class="move-entry" data-review="${i + 1}">${escapeHtml(moves[i])}</button>${moves[i + 1] ? `<button class="move-entry" data-review="${i + 2}">${escapeHtml(moves[i + 1])}</button>` : '<span></span>'}`;
      container.append(row);
    }
  }
  container.querySelectorAll("[data-review]").forEach((button) => {
    button.addEventListener("click", () => {
      local.reviewIndex = Number(button.dataset.review);
      document.querySelector("#reviewControls").hidden = false;
      document.querySelector("#reviewPosition").textContent = `Move ${local.reviewIndex}`;
      document.querySelector("#reviewLocalGame").textContent = "Exit review";
      renderLocal();
    });
  });
  const review = document.querySelector("#reviewControls");
  review.hidden = local.reviewIndex === null;
  if (local.reviewIndex !== null) document.querySelector("#reviewPosition").textContent = local.reviewIndex === 0 ? "Start" : `Move ${local.reviewIndex}`;
  document.querySelector("#reviewLocalGame").textContent = local.reviewIndex === null ? "Review moves" : "Exit review";
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function makeNewLocalGame() {
  local.mode = document.querySelector("#localMode").value;
  local.chess = new Chess();
  local.chessi = local.mode === "chessi" ? createChessiGame() : null;
  local.selected = null;
  local.lastMove = null;
  local.reviewIndex = null;
  local.positions = [local.chess.fen()];
  renderLocal();
}

function handleBoardClick(mode, square) {
  if (mode === "online") {
    handleOnlineBoardClick(square);
    return;
  }
  if (local.reviewIndex !== null) return;
  if (local.mode === "standard") {
    if (local.chess.isGameOver()) return;
    if (local.selected) {
      const move = local.chess.moves({ square: local.selected, verbose: true }).find((candidate) => candidate.to === square);
      if (move) {
        if (move.promotion) {
          openPromotion(["q", "r", "b", "n"], (promotion) => makeStandardMove(local.selected, square, promotion));
        } else {
          makeStandardMove(local.selected, square);
        }
        return;
      }
    }
    const piece = local.chess.get(square);
    local.selected = piece?.color === local.chess.turn() ? square : null;
  } else {
    if (local.chessi.over) return;
    const [col, row] = [square.charCodeAt(0) - 65, 6 - Number(square[1])];
    const piece = local.chessi.board[row]?.[col];
    if (local.selected) {
      const possible = chessiLegalMoves(local.chessi, local.selected).some((move) => move.to.row === row && move.to.col === col);
      if (possible) {
        const moving = local.chessi.board[6 - Number(local.selected[1])][local.selected.charCodeAt(0) - 65];
        if (moving.type === "p" && (row === 0 || row === 5)) {
          const from = local.selected;
          openPromotion(["r", "n"], (promotion) => makeChessiMoveAndRender(from, square, promotion));
        } else {
          makeChessiMoveAndRender(local.selected, square);
        }
        return;
      }
    }
    local.selected = piece?.color === local.chessi.turn ? square : null;
  }
  renderLocal();
}

function makeStandardMove(from, to, promotion) {
  try {
    const move = local.chess.move({ from, to, ...(promotion ? { promotion } : {}) });
    local.lastMove = { from: move.from, to: move.to };
    local.positions.push(local.chess.fen());
    local.selected = null;
    renderLocal();
  } catch {
    notify("That move is not legal.", "error");
  }
}

function makeChessiMoveAndRender(from, to, promotion) {
  const result = makeChessiMove(local.chessi, from, to, promotion);
  if (!result.ok) {
    notify("That move is not legal.", "error");
    return;
  }
  const item = local.chessi.history.at(-1);
  const fromSquare = item.notation.slice(1, 3);
  const toSquare = item.notation.slice(4, 6);
  item.move = { from: fromSquare, to: toSquare };
  local.selected = null;
  renderLocal();
}

function openPromotion(choices, onChoose) {
  pendingPromotion = onChoose;
  const options = document.querySelector("#promotionOptions");
  options.classList.toggle("two-options", choices.length === 2);
  options.replaceChildren();
  const names = { q: "Queen", r: "Rook", b: "Bishop", n: "Knight" };
  for (const type of choices) {
    const button = document.createElement("button");
    button.className = "promotion-choice";
    button.type = "button";
    const color = currentView === "online"
      ? online.state.turn
      : local.mode === "chessi"
        ? local.chessi.turn
        : local.chess.turn();
    button.innerHTML = `${pieceSvg(type, color)}<span>${names[type]}</span>`;
    button.addEventListener("click", () => {
      document.querySelector("#promotionOverlay").hidden = true;
      const action = pendingPromotion;
      pendingPromotion = null;
      action?.(type);
    });
    options.append(button);
  }
  document.querySelector("#promotionOverlay").hidden = false;
  options.querySelector("button")?.focus();
}

function changeReview(step) {
  const total = local.mode === "chessi" ? local.chessi.history.length : local.chess.history().length;
  const next = Math.max(0, Math.min(total, (local.reviewIndex ?? 0) + step));
  local.reviewIndex = next;
  renderLocal();
}

function connectionLabel() {
  const badge = document.querySelector("#connectionBadge");
  const name = online.connectionStatus;
  badge.classList.toggle("connected", name === "Connected");
  badge.classList.toggle("disconnected", name !== "Connected");
  badge.querySelector("span").textContent = name;
}

function renderOnline() {
  connectionLabel();
  const lobby = document.querySelector("#onlineLobby");
  const searching = document.querySelector("#searchingPanel");
  const reconnecting = document.querySelector("#reconnectingPanel");
  const game = document.querySelector("#onlineGame");
  lobby.hidden = online.phase !== "ready";
  searching.hidden = online.phase !== "searching";
  reconnecting.hidden = online.phase !== "reconnecting";
  game.hidden = online.phase !== "playing";
  document.querySelector("#username").value = online.username;
  document.querySelector("#onlineError").textContent = online.phase === "ready" ? online.notice : "";
  if (online.phase === "playing" && online.state) renderOnlineGame();
}

function renderOnlineGame() {
  const state = online.state;
  const opponentName = state.opponent?.username ?? "Opponent";
  const mine = state.you;
  const turnColor = state.turn === "w" ? "white" : "black";
  document.querySelector("#onlineRules").innerHTML = CHESSI_RULES.map((rule) => `<li>${rule}</li>`).join("");
  document.querySelector("#onlineOpponent").innerHTML = onlinePlayerBadge(opponentName, state.opponent?.color, state.status === "active" && turnColor === state.opponent?.color);
  document.querySelector("#onlineMe").innerHTML = onlinePlayerBadge(mine.username, mine.color, state.status === "active" && turnColor === mine.color);
  renderBoard(document.querySelector("#onlineBoard"), "online");
  const turnText = state.status === "finished" ? resultText(state) : turnColor === mine.color ? "Your turn" : `${opponentName} to move`;
  const checkText = state.check && state.status === "active" ? " · Check" : "";
  document.querySelector("#onlineStatus").textContent = `${turnText}${checkText}`;
  document.querySelector("#onlineNotice").textContent = online.notice;
  const offeredByOpponent = state.offerPending && state.drawOfferedBy !== mine.username;
  document.querySelector("#drawResponse").hidden = !offeredByOpponent || state.status !== "active";
  document.querySelector("#offerDraw").hidden = state.offerPending || state.status !== "active";
  document.querySelector("#resignGame").hidden = state.status !== "active";
  document.querySelector("#findAnother").hidden = state.status !== "finished";
  const history = document.querySelector("#onlineMoveHistory");
  history.replaceChildren();
  document.querySelector("#onlineMoveCount").textContent = `${state.history.length} ${state.history.length === 1 ? "move" : "moves"}`;
  if (!state.history.length) {
    history.innerHTML = '<p class="empty-note">Game moves will appear here.</p>';
  } else {
    for (let i = 0; i < state.history.length; i += 2) {
      const row = document.createElement("div");
      row.className = "move-row";
      row.innerHTML = `<span class="move-number">${String(Math.floor(i / 2) + 1).padStart(2, "0")}</span><span class="move-entry">${escapeHtml(state.history[i])}</span><span class="move-entry">${state.history[i + 1] ? escapeHtml(state.history[i + 1]) : ""}</span>`;
      history.append(row);
    }
    history.scrollTop = history.scrollHeight;
  }
}

function onlinePlayerBadge(username, color, active) {
  return `<div class="player-name"><span class="player-disc ${color === "white" ? "white" : "black"}">${color === "white" ? "W" : "B"}</span><strong>${escapeHtml(username || "Opponent")}</strong><span class="online-label">${color || ""}</span></div><span class="turn-indicator ${active ? "turn-active" : ""}">${active ? "TO MOVE" : ""}</span>`;
}

function resultText(state) {
  if (state.result === "draw") {
    const reasons = {
      agreement: "agreed",
      stalemate: "stalemate",
      "threefold-repetition": "threefold repetition",
      "fifty-move-rule": "50-move rule",
      "insufficient-material": "insufficient material",
    };
    return `Draw · ${reasons[state.reason] ?? state.reason}`;
  }
  if (state.result === state.you.color) return `You win · ${state.reason}`;
  return `You lose · ${state.reason}`;
}

function handleOnlineBoardClick(square) {
  const state = online.state;
  if (!state || state.status !== "active" || onlineMovePending || (state.turn === "w" ? "white" : "black") !== state.you.color) return;
  if (state.mode === "chessi") {
    const [col, row] = [square.charCodeAt(0) - 65, 6 - Number(square[1])];
    const piece = state.board[row]?.[col];
    if (online.selected) {
      const move = chessiLegalMoves(state, online.selected).find(
        (candidate) => candidate.to.row === row && candidate.to.col === col,
      );
      if (move) {
        const from = online.selected;
        const moving = state.board[6 - Number(from[1])][from.charCodeAt(0) - 65];
        if (moving.type === "p" && (row === 0 || row === 5)) {
          openPromotion(["r", "n"], (promotion) => sendOnlineMove(from, square, promotion));
        } else {
          sendOnlineMove(from, square);
        }
        return;
      }
    }
    online.selected = piece?.color === (state.you.color === "white" ? "w" : "b") ? square : null;
    renderOnlineGame();
    return;
  }
  const chess = new Chess(state.fen);
  if (online.selected) {
    const move = chess.moves({ square: online.selected, verbose: true }).find((candidate) => candidate.to === square);
    if (move) {
      if (move.promotion) {
        openPromotion(["q", "r", "b", "n"], (promotion) => sendOnlineMove(online.selected, square, promotion));
      } else {
        sendOnlineMove(online.selected, square);
      }
      return;
    }
  }
  const piece = chess.get(square);
  online.selected = piece?.color === (state.you.color === "white" ? "w" : "b") ? square : null;
  renderOnlineGame();
}

async function sendOnlineMove(from, to, promotion) {
  onlineMovePending = true;
  const response = await emitAck("game:move", {
    gameId: online.gameId,
    resumeToken: online.resumeToken,
    from,
    to,
    ...(promotion ? { promotion } : {}),
  });
  onlineMovePending = false;
  if (!response.ok) notify(response.error?.message ?? "The move could not be made.", "error");
  else online.selected = null;
}

function handleOnlineState(state) {
  online.state = state;
  online.gameId = state.gameId;
  online.phase = "playing";
  online.selected = null;
  online.notice = "";
  saveOnlineSession();
  if (currentView === "online") renderOnline();
}

socket.on("connect", async () => {
  online.connectionStatus = "Connected";
  connectionLabel();
  if (!online.resumeToken || !online.gameId) {
    if (online.phase === "searching") {
      online.phase = "ready";
      online.notice = "Connection lost. Please join the queue again.";
    }
    if (currentView === "online") renderOnline();
    return;
  }
  const response = await emitAck("game:rejoin", { resumeToken: online.resumeToken });
  if (!response.ok) {
    online.phase = "ready";
    online.state = null;
    online.notice = response.error?.message ?? "Could not restore the previous game.";
    if (response.error?.code === "game_unavailable") {
      online.gameId = "";
      saveOnlineSession();
    }
    if (currentView === "online") renderOnline();
  }
});

socket.on("disconnect", () => {
  online.connectionStatus = "Reconnecting";
  if (online.phase === "searching") {
    online.phase = "ready";
    online.notice = "Connection lost. Please join the queue again.";
  }
  if (online.phase === "playing") online.notice = "Connection interrupted. Reconnecting…";
  if (currentView === "online") renderOnline();
});

socket.on("connect_error", () => {
  online.connectionStatus = "Offline";
  if (currentView === "online") renderOnline();
});

socket.on("game:state", handleOnlineState);

socket.on("game:notice", (event) => {
  const messages = {
    connected: "Opponent connected. The game has started.",
    "opponent-connected": `${event.username} reconnected.`,
    "opponent-disconnected": `${event.username} disconnected. Waiting for reconnection…`,
    "draw-offered": `${event.username} offered a draw.`,
    "draw-declined": `${event.username} declined the draw.`,
    finished: event.result === "draw" ? `Game drawn · ${event.reason}.` : `Game finished · ${event.reason}.`,
    move: `${event.username} played ${event.notation}.`,
  };
  online.notice = event.message || messages[event.type] || "";
  if (event.type === "draw-offered") notify(`${event.username} offered a draw.`);
  if (event.type === "finished") notify(messages.finished, "success");
  if (event.type === "opponent-disconnected") notify(messages[event.type], "error");
  if (currentView === "online") renderOnline();
});

document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-view]");
  if (target) {
    event.preventDefault();
    setView(target.dataset.view);
  }
});

document.querySelector("#localMode").addEventListener("change", makeNewLocalGame);
document.querySelector("#newLocalGame").addEventListener("click", makeNewLocalGame);
document.querySelector("#reviewLocalGame").addEventListener("click", () => {
  if (local.reviewIndex !== null) local.reviewIndex = null;
  else {
    const total = local.mode === "chessi" ? local.chessi.history.length : local.chess.history().length;
    if (!total) {
      notify("Play a move before reviewing the game.");
      return;
    }
    local.reviewIndex = 0;
    local.selected = null;
  }
  renderLocal();
});
document.querySelector("#reviewPrevious").addEventListener("click", () => changeReview(-1));
document.querySelector("#reviewNext").addEventListener("click", () => changeReview(1));
document.querySelector("#orientationSetting").value = orientation.value;
document.querySelector("#orientationSetting").addEventListener("change", (event) => {
  orientation.value = event.target.value;
  localStorage.setItem("chessi-orientation", orientation.value);
  renderLocal();
  if (online.state && currentView === "online") renderOnlineGame();
});

document.querySelector("#matchForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (queueJoinPending) return;
  const username = document.querySelector("#username").value.trim();
  const error = document.querySelector("#onlineError");
  if (!/^[\p{L}\p{N}_ -]{2,20}$/u.test(username)) {
    error.textContent = "Choose a name between 2 and 20 characters.";
    return;
  }
  if (!socket.connected) {
    error.textContent = "The game server is not connected yet. Please try again.";
    return;
  }
  online.username = username;
  queueJoinPending = true;
  document.querySelector("#playOnline").disabled = true;
  const response = await emitAck("queue:join", { username, ...(online.resumeToken ? { resumeToken: online.resumeToken } : {}) });
  queueJoinPending = false;
  document.querySelector("#playOnline").disabled = false;
  if (!response.ok) {
    error.textContent = response.error?.message ?? "Could not join matchmaking.";
    return;
  }
  online.resumeToken = response.resumeToken;
  online.phase = "searching";
  online.notice = "";
  saveOnlineSession();
  renderOnline();
});

document.querySelector("#cancelSearch").addEventListener("click", async () => {
  const response = await emitAck("queue:cancel", { resumeToken: online.resumeToken });
  if (!response.ok) {
    notify(response.error?.message ?? "Could not cancel search.", "error");
    return;
  }
  online.phase = "ready";
  clearOnlineSession();
  renderOnline();
});

document.querySelector("#offerDraw").addEventListener("click", async () => {
  const response = await emitAck("game:offer-draw", { gameId: online.gameId, resumeToken: online.resumeToken });
  if (!response.ok) notify(response.error?.message ?? "Could not offer a draw.", "error");
});
document.querySelector("#acceptDraw").addEventListener("click", async () => {
  const response = await emitAck("game:respond-draw", { gameId: online.gameId, resumeToken: online.resumeToken, accept: true });
  if (!response.ok) notify(response.error?.message ?? "Could not accept the draw.", "error");
});
document.querySelector("#declineDraw").addEventListener("click", async () => {
  const response = await emitAck("game:respond-draw", { gameId: online.gameId, resumeToken: online.resumeToken, accept: false });
  if (!response.ok) notify(response.error?.message ?? "Could not decline the draw.", "error");
});
document.querySelector("#resignGame").addEventListener("click", async () => {
  if (!window.confirm("Resign this game?")) return;
  const response = await emitAck("game:resign", { gameId: online.gameId, resumeToken: online.resumeToken });
  if (!response.ok) notify(response.error?.message ?? "Could not resign.", "error");
});
document.querySelector("#findAnother").addEventListener("click", () => {
  online.phase = "ready";
  online.state = null;
  online.gameId = "";
  online.selected = null;
  saveOnlineSession();
  renderOnline();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !document.querySelector("#promotionOverlay").hidden) {
    document.querySelector("#promotionOverlay").hidden = true;
    pendingPromotion = null;
  } else if (event.key === "Escape" && currentView === "local" && local.reviewIndex !== null) {
    local.reviewIndex = null;
    renderLocal();
  }
  if (currentView === "local" && local.reviewIndex !== null) {
    if (event.key === "ArrowLeft") changeReview(-1);
    if (event.key === "ArrowRight") changeReview(1);
  }
});

function createHeroBoard() {
  const heroBoard = document.querySelector("#heroBoard");
  const pattern = [
    ["r", "n", "k", "n", "r"],
    ["p", "p", "p", "p", "p"],
    ["", "", "", "", ""],
    ["", "", "", "", ""],
    ["P", "P", "P", "P", "P"],
    ["R", "N", "K", "N", "R"],
  ].flat();
  pattern.forEach((piece, index) => {
    const square = document.createElement("span");
    square.className = `art-square ${(Math.floor(index / 5) + index % 5) % 2 ? "art-green" : ""}${piece ? " art-piece" : ""}`;
    if (piece) {
      const color = piece === piece.toUpperCase() ? "white" : "black";
      square.innerHTML = pieceSvg(piece.toLowerCase(), color);
    }
    heroBoard.append(square);
  });
}

createHeroBoard();
renderLocal();
connectionLabel();
if (online.resumeToken && online.gameId) online.phase = "reconnecting";
setView("home");
