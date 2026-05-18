const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const bcrypt = require("bcrypt");
const fs = require("fs");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const USERS_FILE = "./users.json";

// ---------------- USERS ----------------
function loadUsers() {
    if (!fs.existsSync(USERS_FILE)) return {};
    return JSON.parse(fs.readFileSync(USERS_FILE));
}

function saveUsers(users) {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

let users = loadUsers();

// ---------------- GAME STATE ----------------
const rooms = {};

function checkWinner(board) {
    const wins = [
        [0,1,2],[3,4,5],[6,7,8],
        [0,3,6],[1,4,7],[2,5,8],
        [0,4,8],[2,4,6]
    ];

    for (const [a,b,c] of wins) {
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return board[a];
        }
    }
    return null;
}

// ---------------- SOCKETS ----------------
io.on("connection", (socket) => {

    socket.user = null;

    // SIGNUP
    socket.on("signup", async ({ username, password }, cb) => {
        if (users[username]) return cb({ ok:false, error:"Username exists" });

        users[username] = {
            password: await bcrypt.hash(password, 10)
        };

        saveUsers(users);
        socket.user = username;

        cb({ ok:true });
    });

    // LOGIN
    socket.on("login", async ({ username, password }, cb) => {
        const user = users[username];
        if (!user) return cb({ ok:false, error:"User not found" });

        const ok = await bcrypt.compare(password, user.password);
        if (!ok) return cb({ ok:false, error:"Wrong password" });

        socket.user = username;
        cb({ ok:true });
    });

    // ---------------- CHAT ----------------
    socket.on("chatMessage", (msg) => {
        if (!socket.user) return;

        io.emit("chatMessage", {
            user: socket.user,
            msg
        });
    });

    // ---------------- GAME ----------------
    socket.on("joinGame", (roomId) => {
        if (!rooms[roomId]) {
            rooms[roomId] = {
                board: Array(9).fill(null),
                players: [],
                turn: "X"
            };
        }

        const room = rooms[roomId];
        if (room.players.length >= 2) return;

        room.players.push(socket.id);
        socket.roomId = roomId;

        socket.join(roomId);

        io.to(roomId).emit("gameState", room);
    });

    socket.on("makeMove", (index) => {
        const room = rooms[socket.roomId];
        if (!room) return;

        const playerIndex = room.players.indexOf(socket.id);
        const symbol = playerIndex === 0 ? "X" : "O";

        if (room.turn !== symbol) return;
        if (room.board[index]) return;

        room.board[index] = symbol;

        const winner = checkWinner(room.board);

        if (winner) {
            io.to(socket.roomId).emit("gameOver", { winner });
            room.board = Array(9).fill(null);
            room.turn = "X";
        } else {
            room.turn = room.turn === "X" ? "O" : "X";
        }

        io.to(socket.roomId).emit("gameState", room);
    });
});

server.listen(3000, () => {
    console.log("Server running on http://localhost:3000");
});