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
});

// WIN LINE
function drawLine(line) {
    const winLine = document.getElementById("winLine");
    winLine.innerHTML = "";

    const el = document.createElement("div");
    el.style.position = "absolute";
    el.style.width = "100%";
    el.style.height = "4px";
    el.style.background = "red";
    el.style.top = "50%";
    el.style.transform = "rotate(45deg)";

    winLine.appendChild(el);
}

// GAME OVER
socket.on("gameOver", (data) => {
    gameStatus.innerText = "Winner: " + data.winner;

    drawLine(data.line);

    setTimeout(() => {
        document.getElementById("winLine").innerHTML = "";
        game.style.display = "none";
        menu.style.display = "block";
    }, 1500);
});