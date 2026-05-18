const socket = io();

// DOM
const auth = document.getElementById("auth");
const menu = document.getElementById("menu");
const queue = document.getElementById("queue");
const game = document.getElementById("game");

const boardEl = document.getElementById("board");
const gameStatus = document.getElementById("gameStatus");

const chatPanel = document.getElementById("chatPanel");
const chatToggleBtn = document.getElementById("chatToggleBtn");

const messages = document.getElementById("messages");
const msgInput = document.getElementById("msgInput");

const username = document.getElementById("username");
const password = document.getElementById("password");
const status = document.getElementById("status");

const leaderboardPanel = document.getElementById("leaderboardPanel");
const leaderboardList = document.getElementById("leaderboardList");

let currentPlayers = [];
let disconnectCountdown = null;

// =========================
// AUTH
// =========================
function login() {
    socket.emit("login", {
        username: username.value,
        password: password.value
    }, (res) => {
        if (!res.ok) {
            status.innerText = "Login failed";
            return;
        }

        enterMenu();
    });
}

function signup() {
    socket.emit("signup", {
        username: username.value,
        password: password.value
    }, (res) => {
        if (!res.ok) {
            status.innerText = "Signup failed";
            return;
        }

        enterMenu();
    });
}

function enterMenu() {
    auth.style.display = "none";
    menu.style.display = "flex";
    chatToggleBtn.style.display = "flex";
}

// =========================
// QUEUE
// =========================
function enterQueue() {
    menu.style.display = "none";
    queue.style.display = "flex";

    socket.emit("joinQueue");
}

// =========================
// MATCH FOUND
// =========================
socket.on("matchFound", () => {
    queue.style.display = "none";
    game.style.display = "flex";
    gameStatus.innerText = "Game started";
});

// =========================
// BOARD RENDER
// =========================
function render(board) {
    boardEl.innerHTML = "";

    board.forEach((cell, i) => {
        const tile = document.createElement("div");
        tile.className = "cell";
        tile.textContent = cell || "";

        tile.onclick = () => {
            socket.emit("makeMove", i);
        };

        boardEl.appendChild(tile);
    });
}

// =========================
// PLAYER LABELS
// =========================
function setPlayerNames(state) {
    const youLabel = document.getElementById("youLabel");
    const opponentLabel = document.getElementById("opponentLabel");

    const meId = socket.id;

    const meIndex = state.players.findIndex(p => p.id === meId);
    const opponentIndex = state.players.findIndex(p => p.id !== meId);

    const mePlayer = state.players[meIndex];
    const opponentPlayer = state.players[opponentIndex];

    const meSymbol = meIndex === 0 ? "X" : "O";
    const opponentSymbol = opponentIndex === 0 ? "X" : "O";

    youLabel.innerText = `You: ${mePlayer?.user || "?"} (${meSymbol})`;
    opponentLabel.innerText = `Opponent: ${opponentPlayer?.user || "?"} (${opponentSymbol})`;
}

// =========================
// GAME STATE
// =========================
socket.on("gameState", (state) => {
    currentPlayers = state.players;

    render(state.board);
    setPlayerNames(state);

    const turnIndex = state.turn === "X" ? 0 : 1;
    const turnPlayer = state.players[turnIndex];

    gameStatus.innerText = "Turn: " + (turnPlayer?.user || state.turn);
});

// =========================
// DISCONNECT GRACE UI
// =========================
socket.on("opponentDisconnected", (data) => {
    disconnectCountdown = data.timeLeft;

    gameStatus.innerText =
        `Opponent disconnected... ${disconnectCountdown}s remaining`;
});

socket.on("opponentDisconnectedTick", (data) => {
    disconnectCountdown = data.timeLeft;

    gameStatus.innerText =
        `Opponent reconnecting... ${disconnectCountdown}s remaining`;
});

socket.on("opponentReconnected", () => {
    gameStatus.innerText = "Opponent reconnected!";
});

// =========================
// WIN LINE DRAW
// =========================
function drawLine(line) {
    if (!line) return;

    const winLine = document.getElementById("winLine");
    winLine.innerHTML = "";

    const board = document.getElementById("board");
    const tiles = board.children;

    const a = tiles[line[0]].getBoundingClientRect();
    const c = tiles[line[2]].getBoundingClientRect();

    const boardRect = board.getBoundingClientRect();

    const x1 = a.left + a.width / 2 - boardRect.left;
    const y1 = a.top + a.height / 2 - boardRect.top;

    const x2 = c.left + c.width / 2 - boardRect.left;
    const y2 = c.top + c.height / 2 - boardRect.top;

    const length = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
    const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;

    const lineEl = document.createElement("div");

    lineEl.style.position = "absolute";
    lineEl.style.left = `${x1}px`;
    lineEl.style.top = `${y1}px`;
    lineEl.style.width = `${length}px`;
    lineEl.style.height = "6px";
    lineEl.style.background = "red";
    lineEl.style.transformOrigin = "0 50%";
    lineEl.style.transform = `rotate(${angle}deg)`;
    lineEl.style.borderRadius = "999px";

    document.getElementById("winLine").appendChild(lineEl);
}

// =========================
// GAME OVER
// =========================
socket.on("gameOver", (data) => {

    if (data.disconnected) {
        gameStatus.innerText = "You win! Opponent disconnected.";
    }
    else if (data.winner === "Draw") {
        gameStatus.innerText = "Draw!";
    }
    else {
        const winnerIndex = data.winner === "X" ? 0 : 1;
        const winnerPlayer = currentPlayers[winnerIndex];

        gameStatus.innerText =
            "Winner: " + (winnerPlayer?.user || data.winner);

        drawLine(data.line);
    }

    setTimeout(() => {
        document.getElementById("winLine").innerHTML = "";
        game.style.display = "none";
        menu.style.display = "flex";
    }, 1500);
});

// =========================
// CHAT
// =========================
function toggleChat() {
    chatPanel.classList.toggle("hidden");
}

function sendMessage() {
    if (!msgInput.value.trim()) return;

    socket.emit("chatMessage", msgInput.value);
    msgInput.value = "";
}

msgInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") sendMessage();
});

socket.on("chatMessage", (data) => {
    const div = document.createElement("div");
    div.className = "msg";
    div.textContent = `${data.user}: ${data.msg}`;

    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
});

// =========================
// LEADERBOARD
// =========================
function openLeaderboard() {
    leaderboardPanel.classList.remove("hidden");
    socket.emit("getLeaderboard");
}

function closeLeaderboard() {
    leaderboardPanel.classList.add("hidden");
}

socket.on("leaderboardData", (data) => {
    leaderboardList.innerHTML = "";

    data.forEach((player, i) => {
        const div = document.createElement("div");
        div.className = "lbEntry";

        div.innerHTML = `
            <strong>#${i + 1} ${player.user}</strong><br>
            Wins: ${player.wins}<br>
            Losses: ${player.losses}<br>
            Draws: ${player.draws}<br>
            Played: ${player.played}
        `;

        leaderboardList.appendChild(div);
    });
});