const socket = io();

// ---------------- DOM CACHE (IMPORTANT FIX) ----------------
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

// ---------------- AUTH ----------------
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

// ---------------- MENU ----------------
function enterMenu() {
    auth.style.display = "none";
    menu.style.display = "block";
    chatToggleBtn.style.display = "block";
}

// ---------------- QUEUE ----------------
function enterQueue() {
    menu.style.display = "none";
    queue.style.display = "block";

    socket.emit("joinQueue");
}

// ---------------- MATCH FOUND ----------------
socket.on("matchFound", () => {
    queue.style.display = "none";
    game.style.display = "block";

    gameStatus.innerText = "Game starting...";
});

// ---------------- CHAT ----------------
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

// ---------------- GAME RENDER ----------------
function render(board) {
    boardEl.innerHTML = "";

    board.forEach((cell, i) => {
        const tile = document.createElement("div");

        tile.style = `
            height:80px;
            background:#222;
            display:flex;
            justify-content:center;
            align-items:center;
            margin:2px;
            border-radius:8px;
            font-size:24px;
        `;

        tile.textContent = cell || "";

        tile.onclick = () => {
            socket.emit("makeMove", i);
        };

        boardEl.appendChild(tile);
    });
}

// ---------------- GAME UPDATES ----------------
socket.on("gameState", (state) => {
    if (!state) return;

    render(state.board);
    gameStatus.innerText = "Turn: " + state.turn;
});

socket.on("gameOver", (data) => {
    gameStatus.innerText = "Winner: " + data.winner;
});