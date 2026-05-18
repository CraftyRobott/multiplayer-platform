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

// AUTH
function login() {
    socket.emit("login", {
        username: username.value,
        password: password.value
    }, (res) => {
        if (!res.ok) return status.innerText = res.error;
        enterMenu();
    });
}

function signup() {
    socket.emit("signup", {
        username: username.value,
        password: password.value
    }, (res) => {
        if (!res.ok) return status.innerText = res.error;
        enterMenu();
    });
}

// MENU
function enterMenu() {
    auth.style.display = "none";
    menu.style.display = "block";
    chatToggleBtn.style.display = "block";
}

function setPlayerNames(state) {
    const youLabel = document.getElementById("youLabel");
    const opponentLabel = document.getElementById("opponentLabel");

    const me = socket.user;

    const mePlayer = state.players.find(p => p.user === me);
    const opponentPlayer = state.players.find(p => p.user !== me);

    youLabel.innerText = "You: " + (mePlayer?.user || "You");
    opponentLabel.innerText = "Opponent: " + (opponentPlayer?.user || "Waiting...");
}

// QUEUE
function enterQueue() {
    menu.style.display = "none";
    queue.style.display = "block";

    socket.emit("joinQueue");
}

// MATCH
socket.on("matchFound", () => {
    queue.style.display = "none";
    game.style.display = "block";

    gameStatus.innerText = "Game started";
});

// CHAT
function toggleChat() {
    chatPanel.classList.toggle("hidden");
}

function sendMessage() {
    if (!msgInput.value.trim()) return;

    socket.emit("chatMessage", msgInput.value);
    msgInput.value = "";
}

socket.on("chatMessage", (data) => {
    const div = document.createElement("div");
    div.className = "msg";
    div.textContent = `${data.user}: ${data.msg}`;

    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
});

// GAME RENDER
function render(board) {
    boardEl.innerHTML = "";

    board.forEach((cell, i) => {
        const tile = document.createElement("div");

        tile.textContent = cell || "";

        tile.onclick = () => socket.emit("makeMove", i);

        boardEl.appendChild(tile);
    });
}

socket.on("gameState", (state) => {
    render(state.board);

    gameStatus.innerText = "Turn: " + state.turn;

    setPlayerNames(state);
});

// WIN LINE
function drawLine(line) {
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

    const length = Math.sqrt((x2 - x1)**2 + (y2 - y1)**2);
    const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;

    const lineEl = document.createElement("div");

    lineEl.style.position = "absolute";
    lineEl.style.left = `${x1}px`;
    lineEl.style.top = `${y1}px`;

    lineEl.style.width = `${length}px`;
    lineEl.style.height = "5px";
    lineEl.style.background = "red";

    lineEl.style.transformOrigin = "0 50%";
    lineEl.style.transform = `rotate(${angle}deg)`;

    winLine.appendChild(lineEl);
}

// GAME OVER
socket.on("gameOver", (data) => {
    if (data.draw) {
        gameStatus.innerText = "It's a Draw!";
    } else {
        gameStatus.innerText = "Winner: " + data.winner;
        drawLine(data.line);
    }

    setTimeout(() => {
        document.getElementById("winLine").innerHTML = "";

        game.style.display = "none";
        menu.style.display = "block";
    }, 1500);
});