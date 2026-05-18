const socket = io();

// ---------- AUTH ----------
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

// ---------- MENU ----------
function enterMenu() {
    auth.style.display = "none";
    menu.style.display = "block";
    chatToggleBtn.style.display = "block";
}

// ---------- CHAT ----------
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

// ---------- GAME ----------
let room = "room1";

function openGame() {
    menu.style.display = "none";
    game.style.display = "block";
}

function joinGame() {
    socket.emit("joinGame", room);
}

function render(board) {
    boardEl.innerHTML = "";
    board.forEach((cell, i) => {
        const d = document.createElement("div");

        d.style = `
            width:100%;
            height:80px;
            display:flex;
            justify-content:center;
            align-items:center;
            background:#222;
            margin:2px;
            border-radius:8px;
            font-size:24px;
        `;

        d.textContent = cell || "";
        d.onclick = () => socket.emit("makeMove", i);

        boardEl.appendChild(d);
    });
}

socket.on("gameState", (state) => {
    render(state.board);
    gameStatus.innerText = "Turn: " + state.turn;
});

socket.on("gameOver", (data) => {
    gameStatus.innerText = "Winner: " + data.winner;
});