import { randomInt, randomUUID } from "node:crypto";
import { chessiCheckSquare, createChessiGame, makeChessiMove } from "../shared/chessi-rules.js";

const USERNAME_PATTERN = /^[\p{L}\p{N}_ -]{2,20}$/u;
const RECONNECT_GRACE_MS = 30_000;
const FINISHED_GAME_TTL_MS = 10 * 60_000;

export function createMatchmaker(io, { reconnectGraceMs = RECONNECT_GRACE_MS } = {}) {
  const queue = [];
  const players = new Map();
  const games = new Map();
  const socketPlayers = new Map();

  function acknowledge(callback, response) {
    if (typeof callback === "function") callback(response);
  }

  function validateUsername(value) {
    if (typeof value !== "string") return null;
    const username = value.trim();
    return USERNAME_PATTERN.test(username) ? username : null;
  }

  function reject(callback, code, message) {
    acknowledge(callback, { ok: false, error: { code, message } });
  }

  function getPlayer(socket, token, gameId) {
    if (typeof token !== "string" || typeof gameId !== "string") return null;
    const player = players.get(token);
    if (!player || player.socketId !== socket.id || player.gameId !== gameId) {
      return null;
    }
    return player;
  }

  function serializeGame(game, player) {
    const opponent = players.get(game.players[player.color === "white" ? "black" : "white"]);
    const chessi = game.chessi;
    return {
      gameId: game.id,
      mode: "chessi",
      board: chessi.board.map((row) => row.map((piece) => piece && { ...piece })),
      turn: chessi.turn,
      check: chessiCheckSquare(chessi) !== null,
      history: chessi.history.map((move) => move.notation),
      lastMove: chessi.lastMove,
      status: game.status,
      result: game.result,
      reason: game.reason,
      offerPending: game.drawOffer !== null,
      drawOfferedBy: game.drawOffer ? players.get(game.drawOffer)?.username ?? null : null,
      you: { username: player.username, color: player.color },
      opponent: opponent
        ? { username: opponent.username, color: opponent.color }
        : null,
    };
  }

  function broadcastState(game) {
    for (const token of Object.values(game.players)) {
      const player = players.get(token);
      if (player?.socketId) {
        io.to(player.socketId).emit("game:state", serializeGame(game, player));
      }
    }
  }

  function notifyGame(game, notification) {
    for (const token of Object.values(game.players)) {
      const player = players.get(token);
      if (player?.socketId) io.to(player.socketId).emit("game:notice", notification);
    }
  }

  function finishGame(game, result, reason) {
    if (game.status !== "active") return;
    game.status = "finished";
    game.result = result;
    game.reason = reason;
    clearTimeout(game.disconnectTimer);
    game.disconnectTimer = null;
    broadcastState(game);
    notifyGame(game, { type: "finished", result, reason });
    game.cleanupTimer = setTimeout(() => {
      games.delete(game.id);
      for (const token of Object.values(game.players)) {
        const player = players.get(token);
        if (player?.gameId === game.id) players.delete(token);
      }
    }, FINISHED_GAME_TTL_MS);
    game.cleanupTimer.unref?.();
  }

  function removeFromQueue(token) {
    const index = queue.indexOf(token);
    if (index !== -1) queue.splice(index, 1);
  }

  function createGame(first, second) {
    const firstColor = randomInt(2) === 0 ? "white" : "black";
    const white = firstColor === "white" ? first : second;
    const black = white === first ? second : first;
    const game = {
      id: randomUUID(),
      chessi: createChessiGame(),
      players: { white: white.token, black: black.token },
      status: "active",
      result: null,
      reason: null,
      drawOffer: null,
      disconnectTimer: null,
      cleanupTimer: null,
    };
    games.set(game.id, game);
    const assignments = [
      [white, "white"],
      [black, "black"],
    ];
    for (const [player, color] of assignments) {
      player.state = "game";
      player.gameId = game.id;
      player.color = color;
    }
    for (const [player] of assignments) {
      io.to(player.socketId).emit("game:state", serializeGame(game, player));
      io.to(player.socketId).emit("game:notice", {
        type: "connected",
        message: "Opponent connected. Game started.",
      });
    }
  }

  function matchWaitingPlayers() {
    while (queue.length >= 2) {
      const firstToken = queue.shift();
      const secondToken = queue.shift();
      const first = players.get(firstToken);
      const second = players.get(secondToken);
      if (!first?.socketId || !second?.socketId || firstToken === secondToken) {
        if (first?.socketId) queue.unshift(firstToken);
        if (second?.socketId) queue.unshift(secondToken);
        break;
      }
      createGame(first, second);
    }
  }

  io.on("connection", (socket) => {
    socket.on("queue:join", (payload, callback) => {
      const username = validateUsername(payload?.username);
      if (!username) {
        reject(callback, "invalid_username", "Use 2–20 letters, numbers, spaces, underscores, or hyphens.");
        return;
      }

      const requestedToken =
        typeof payload?.resumeToken === "string" && payload.resumeToken.length <= 128
          ? payload.resumeToken
          : null;
      const currentToken = socketPlayers.get(socket.id);
      if (currentToken && requestedToken && requestedToken !== currentToken) {
        reject(callback, "identity_in_use", "This connection already belongs to another player.");
        return;
      }
      let player = currentToken
        ? players.get(currentToken)
        : requestedToken
          ? players.get(requestedToken)
          : null;
      if (player?.socketId && player.socketId !== socket.id) {
        reject(callback, "already_connected", "This player is already connected.");
        return;
      }
      if (player?.gameId && games.get(player.gameId)?.status === "active") {
        reject(callback, "game_in_progress", "Reconnect to your active game before joining another queue.");
        return;
      }

      if (!player) {
        player = {
          token: randomUUID(),
          username,
          socketId: socket.id,
          state: "idle",
          gameId: null,
          color: null,
        };
        players.set(player.token, player);
      } else {
        player.username = username;
        player.socketId = socket.id;
      }

      if (player.state === "waiting") {
        reject(callback, "already_queued", "You are already in the matchmaking queue.");
        return;
      }
      player.state = "waiting";
      socketPlayers.set(socket.id, player.token);
      queue.push(player.token);
      acknowledge(callback, { ok: true, resumeToken: player.token, status: "searching" });
      matchWaitingPlayers();
    });

    socket.on("queue:cancel", (payload, callback) => {
      const token =
        typeof payload?.resumeToken === "string" ? payload.resumeToken : null;
      const queuedPlayer = token ? players.get(token) : null;
      if (!queuedPlayer || queuedPlayer.socketId !== socket.id || queuedPlayer.state !== "waiting") {
        reject(callback, "not_queued", "You are not in the matchmaking queue.");
        return;
      }
      removeFromQueue(token);
      queuedPlayer.state = "idle";
      acknowledge(callback, { ok: true });
    });

    socket.on("game:rejoin", (payload, callback) => {
      const token = payload?.resumeToken;
      const player = typeof token === "string" ? players.get(token) : null;
      const game = player?.gameId ? games.get(player.gameId) : null;
      if (!player || !game || !["active", "finished"].includes(game.status)) {
        reject(callback, "game_unavailable", "No reconnectable game was found.");
        return;
      }
      if (player.socketId) {
        reject(callback, "already_connected", "This player is already connected.");
        return;
      }
      const currentToken = socketPlayers.get(socket.id);
      if (currentToken && currentToken !== token) {
        reject(callback, "identity_in_use", "This connection already belongs to another player.");
        return;
      }
      player.socketId = socket.id;
      socketPlayers.set(socket.id, token);
      clearTimeout(game.disconnectTimer);
      game.disconnectTimer = null;
      socket.emit("game:state", serializeGame(game, player));
      notifyGame(game, { type: "opponent-connected", username: player.username });
      acknowledge(callback, { ok: true, gameId: game.id });
    });

    socket.on("game:move", (payload, callback) => {
      const player = getPlayer(socket, payload?.resumeToken, payload?.gameId);
      const game = player ? games.get(player.gameId) : null;
      if (!player || !game || game.status !== "active") {
        reject(callback, "game_unavailable", "This game is not active.");
        return;
      }
      const expectedColor = game.chessi.turn === "w" ? "white" : "black";
      if (player.color !== expectedColor) {
        reject(callback, "not_your_turn", "It is not your turn.");
        return;
      }
      const { from, to, promotion } = payload ?? {};
      if (
        typeof from !== "string" ||
        typeof to !== "string" ||
        !/^[A-E][1-6]$/.test(from) ||
        !/^[A-E][1-6]$/.test(to) ||
        (promotion !== undefined && !["r", "n"].includes(promotion))
      ) {
        reject(callback, "invalid_move", "The move format is invalid.");
        return;
      }
      const moveResult = makeChessiMove(game.chessi, from, to, promotion);
      if (moveResult.promotionRequired) {
        reject(callback, "promotion_required", "Choose a rook or knight to promote.");
        return;
      }
      if (!moveResult.ok) {
        reject(callback, "illegal_move", "That move is not legal.");
        return;
      }
      const lastMove = game.chessi.history.at(-1);
      if (game.chessi.over && game.chessi.result.includes("checkmate")) {
        finishGame(game, player.color, "checkmate");
      } else if (game.chessi.result === "Draw by stalemate") {
        finishGame(game, "draw", "stalemate");
      } else if (game.chessi.result === "Draw by threefold repetition") {
        finishGame(game, "draw", "threefold-repetition");
      } else if (game.chessi.result === "Draw by the 50-move rule") {
        finishGame(game, "draw", "fifty-move-rule");
      } else {
        broadcastState(game);
      }
      notifyGame(game, { type: "move", notation: lastMove.notation, username: player.username });
      acknowledge(callback, { ok: true, notation: lastMove.notation });
    });

    socket.on("game:offer-draw", (payload, callback) => {
      const player = getPlayer(socket, payload?.resumeToken, payload?.gameId);
      const game = player ? games.get(player.gameId) : null;
      if (!player || !game || game.status !== "active") {
        reject(callback, "game_unavailable", "This game is not active.");
        return;
      }
      if (game.drawOffer) {
        reject(callback, "draw_offer_pending", "A draw offer is already pending.");
        return;
      }
      game.drawOffer = player.token;
      notifyGame(game, { type: "draw-offered", username: player.username });
      broadcastState(game);
      acknowledge(callback, { ok: true });
    });

    socket.on("game:respond-draw", (payload, callback) => {
      const player = getPlayer(socket, payload?.resumeToken, payload?.gameId);
      const game = player ? games.get(player.gameId) : null;
      if (!player || !game || game.status !== "active" || !game.drawOffer) {
        reject(callback, "no_draw_offer", "There is no draw offer to respond to.");
        return;
      }
      if (game.drawOffer === player.token) {
        reject(callback, "own_draw_offer", "You cannot respond to your own draw offer.");
        return;
      }
      if (payload?.accept === true) {
        finishGame(game, "draw", "agreement");
      } else if (payload?.accept === false) {
        const offeringPlayer = players.get(game.drawOffer);
        game.drawOffer = null;
        if (offeringPlayer?.socketId) {
          io.to(offeringPlayer.socketId).emit("game:notice", {
            type: "draw-declined",
            username: player.username,
          });
        }
        broadcastState(game);
      } else {
        reject(callback, "invalid_response", "Choose whether to accept the draw.");
        return;
      }
      acknowledge(callback, { ok: true });
    });

    socket.on("game:resign", (payload, callback) => {
      const player = getPlayer(socket, payload?.resumeToken, payload?.gameId);
      const game = player ? games.get(player.gameId) : null;
      if (!player || !game || game.status !== "active") {
        reject(callback, "game_unavailable", "This game is not active.");
        return;
      }
      finishGame(game, player.color === "white" ? "black" : "white", "resignation");
      acknowledge(callback, { ok: true });
    });

    socket.on("disconnect", () => {
      for (const [token, player] of players) {
        if (player.socketId !== socket.id) continue;
        player.socketId = null;
        if (socketPlayers.get(socket.id) === token) socketPlayers.delete(socket.id);
        if (player.state === "waiting") {
          removeFromQueue(token);
          players.delete(token);
          continue;
        }
        const game = player.gameId ? games.get(player.gameId) : null;
        if (!game || game.status !== "active") {
          if (!game) players.delete(token);
          continue;
        }
        notifyGame(game, { type: "opponent-disconnected", username: player.username });
        clearTimeout(game.disconnectTimer);
        game.disconnectTimer = setTimeout(() => {
          if (game.status !== "active" || players.get(token)?.socketId) return;
          const winner = player.color === "white" ? "black" : "white";
          finishGame(game, winner, "disconnect");
        }, reconnectGraceMs);
        game.disconnectTimer.unref?.();
      }
    });
  });

  return {
    queue,
    players,
    games,
    close() {
      for (const game of games.values()) {
        clearTimeout(game.disconnectTimer);
        clearTimeout(game.cleanupTimer);
      }
    },
  };
}
