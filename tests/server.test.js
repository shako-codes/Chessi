import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { io as createClient } from "socket.io-client";
import { createChessiServer } from "../server/create-server.js";

let server;
let baseUrl;
const clients = new Set();

before(async () => {
  server = createChessiServer({ reconnectGraceMs: 200, serveStatic: false });
  await new Promise((resolve) => server.httpServer.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.httpServer.address().port}`;
});

after(async () => {
  for (const client of clients) client.disconnect();
  await server.close();
});

function connectClient() {
  const client = createClient(baseUrl, { reconnection: false });
  clients.add(client);
  return new Promise((resolve, reject) => {
    client.once("connect", () => resolve(client));
    client.once("connect_error", reject);
  });
}

function receive(client, event, predicate = () => true) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.off(event, handler);
      reject(new Error(`Timed out waiting for ${event}`));
    }, 2_000);
    const handler = (value) => {
      if (!predicate(value)) return;
      clearTimeout(timer);
      client.off(event, handler);
      resolve(value);
    };
    client.on(event, handler);
  });
}

function emit(client, event, payload) {
  return new Promise((resolve) => client.emit(event, payload, resolve));
}

async function findGame(firstName, secondName) {
  const first = await connectClient();
  const firstState = receive(first, "game:state");
  const firstAck = await emit(first, "queue:join", { username: firstName });
  assert.equal(firstAck.ok, true);

  const second = await connectClient();
  const secondState = receive(second, "game:state");
  const secondAck = await emit(second, "queue:join", { username: secondName });
  assert.equal(secondAck.ok, true);
  const [firstGame, secondGame] = await Promise.all([firstState, secondState]);
  return {
    first,
    firstToken: firstAck.resumeToken,
    firstGame,
    second,
    secondToken: secondAck.resumeToken,
    secondGame,
    gameId: firstGame.gameId,
    white: firstGame.you.color === "white" ? first : second,
    whiteToken: firstGame.you.color === "white" ? firstAck.resumeToken : secondAck.resumeToken,
    black: firstGame.you.color === "black" ? first : second,
    blackToken: firstGame.you.color === "black" ? firstAck.resumeToken : secondAck.resumeToken,
  };
}

test("matches two distinct players, syncs moves, and rejects illegal or unauthorized moves", async () => {
  const game = await findGame("Alice", "Bob");
  assert.notEqual(game.firstGame.you.color, game.secondGame.you.color);
  assert.equal(game.firstGame.gameId, game.secondGame.gameId);
  assert.equal(game.firstGame.opponent.color, game.secondGame.you.color);
  assert.equal(game.secondGame.opponent.color, game.firstGame.you.color);
  assert.equal(game.firstGame.opponent.username, game.secondGame.you.username);

  const whiteState = receive(game.white, "game:state", (state) => state.history.length === 1);
  const blackState = receive(game.black, "game:state", (state) => state.history.length === 1);
  const moveAck = await emit(game.white, "game:move", {
    gameId: game.gameId,
    resumeToken: game.whiteToken,
    from: "A2",
    to: "A3",
  });
  assert.equal(moveAck.ok, true);
  const [whiteUpdate, blackUpdate] = await Promise.all([whiteState, blackState]);
  assert.deepEqual(whiteUpdate.board, blackUpdate.board);
  assert.equal(whiteUpdate.history.at(-1), "PA2-A3");
  assert.equal(whiteUpdate.mode, "chessi");

  const turnAck = await emit(game.white, "game:move", {
    gameId: game.gameId,
    resumeToken: game.whiteToken,
    from: "A3",
    to: "A4",
  });
  assert.equal(turnAck.error.code, "not_your_turn");

  const illegalAck = await emit(game.black, "game:move", {
    gameId: game.gameId,
    resumeToken: game.blackToken,
    from: "A5",
    to: "A2",
  });
  assert.equal(illegalAck.error.code, "illegal_move");

  const legalAck = await emit(game.black, "game:move", {
    gameId: game.gameId,
    resumeToken: game.blackToken,
    from: "A5",
    to: "A4",
  });
  assert.equal(legalAck.ok, true);
});

test("draw offers require the opponent's acceptance", async () => {
  const game = await findGame("DrawA", "DrawB");
  const offer = await emit(game.white, "game:offer-draw", {
    gameId: game.gameId,
    resumeToken: game.whiteToken,
  });
  assert.equal(offer.ok, true);
  const declinedStatePromise = receive(game.white, "game:state", (state) => !state.offerPending);
  const decline = await emit(game.black, "game:respond-draw", {
    gameId: game.gameId,
    resumeToken: game.blackToken,
    accept: false,
  });
  assert.equal(decline.ok, true);
  await declinedStatePromise;
  assert.equal((await emit(game.white, "game:offer-draw", {
    gameId: game.gameId,
    resumeToken: game.whiteToken,
  })).ok, true);
  const endedPromise = receive(game.white, "game:state", (state) => state.status === "finished");
  const response = await emit(game.black, "game:respond-draw", {
    gameId: game.gameId,
    resumeToken: game.blackToken,
    accept: true,
  });
  assert.equal(response.ok, true);
  const ended = await endedPromise;
  assert.equal(ended.result, "draw");
  assert.equal(ended.reason, "agreement");
});

test("resignation awards the game to the opponent", async () => {
  const game = await findGame("ResignA", "ResignB");
  const endedPromise = receive(game.black, "game:state", (state) => state.status === "finished");
  await emit(game.white, "game:resign", {
    gameId: game.gameId,
    resumeToken: game.whiteToken,
  });
  const ended = await endedPromise;
  assert.equal(ended.result, "black");
  assert.equal(ended.reason, "resignation");
});

test("cancelled queue entries do not match and usernames are validated", async () => {
  const client = await connectClient();
  const invalid = await emit(client, "queue:join", { username: " " });
  assert.equal(invalid.error.code, "invalid_username");

  const joined = await emit(client, "queue:join", { username: "Waiter" });
  assert.equal(joined.ok, true);
  const duplicateSameConnection = await emit(client, "queue:join", { username: "Waiter" });
  assert.equal(duplicateSameConnection.error.code, "already_queued");
  const duplicate = await connectClient();
  const duplicateJoin = await emit(duplicate, "queue:join", {
    username: "Waiter",
    resumeToken: joined.resumeToken,
  });
  assert.equal(duplicateJoin.error.code, "already_connected");
  assert.equal((await emit(client, "queue:cancel", { resumeToken: joined.resumeToken })).ok, true);
  const other = await connectClient();
  const otherJoin = await emit(other, "queue:join", { username: "PlayerTwo" });
  assert.equal(otherJoin.ok, true);
  const noPrematureMatch = new Promise((resolve, reject) => {
    const handler = () => reject(new Error("Cancelled player was matched"));
    client.once("game:state", handler);
    setTimeout(() => {
      client.off("game:state", handler);
      resolve();
    }, 100);
  });
  await noPrematureMatch;

  const waitingClientState = receive(client, "game:state");
  const otherClientState = receive(other, "game:state");
  const rejoinQueue = await emit(client, "queue:join", {
    username: "Waiter",
    resumeToken: joined.resumeToken,
  });
  assert.equal(rejoinQueue.ok, true);
  const [waiterGame, otherGame] = await Promise.all([waitingClientState, otherClientState]);
  assert.equal(waiterGame.gameId, otherGame.gameId);
});

test("disconnected players are removed from matchmaking", async () => {
  const abandoned = await connectClient();
  const joined = await emit(abandoned, "queue:join", { username: "Abandoned" });
  assert.equal(joined.ok, true);
  abandoned.disconnect();
  await new Promise((resolve) => setTimeout(resolve, 30));

  const next = await connectClient();
  const noMatch = new Promise((resolve, reject) => {
    const handler = () => reject(new Error("Disconnected player was still in the queue"));
    next.once("game:state", handler);
    setTimeout(() => {
      next.off("game:state", handler);
      resolve();
    }, 100);
  });
  const nextJoin = await emit(next, "queue:join", { username: "NextPlayer" });
  assert.equal(nextJoin.ok, true);
  await noMatch;
  next.disconnect();
});

test("a disconnected player can rejoin during the grace period", async () => {
  const game = await findGame("ReconnectA", "ReconnectB");
  const { first } = game;
  const token = game.firstToken;
  const disconnected = receive(game.second, "game:notice", (notice) => notice.type === "opponent-disconnected");
  first.disconnect();
  await disconnected;

  const reconnected = await connectClient();
  const statePromise = receive(reconnected, "game:state");
  const ack = await emit(reconnected, "game:rejoin", { resumeToken: token });
  assert.equal(ack.ok, true);
  const state = await statePromise;
  assert.equal(state.gameId, game.gameId);
  assert.equal(state.you.username, "ReconnectA");
});

test("disconnecting and missing the reconnect window awards the game to the opponent", async () => {
  const game = await findGame("LeavesA", "LeavesB");
  const winnerColor = game.blackToken === game.firstToken
    ? game.firstGame.you.color
    : game.secondGame.you.color;
  const endedPromise = receive(game.black, "game:state", (state) => state.status === "finished");
  game.white.disconnect();
  const ended = await endedPromise;
  assert.equal(ended.result, winnerColor);
  assert.equal(ended.reason, "disconnect");
});
