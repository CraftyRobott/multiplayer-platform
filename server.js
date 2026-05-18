const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const bcrypt = require("bcrypt");
const fs = require("fs");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

// ---------------- USERS ----------------
const USERS_FILE = "./users.json";

function loadUsers() {
    if (!fs.existsSync(USERS_FILE)) return {};
    return JSON.parse(fs.readFileSync(USERS_FILE));
}

function saveUsers(users) {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

let users = loadUsers();

// ---------------- GAME STATE ----------------
const queue = [];
const rooms = {};

// ---------------- WIN CHECK ----------------
function checkWinner(board) {
    const wins = [
        [0,1,2],[3,4,5],[6,7,8],
        [0,3,6],[1,4,7],[2,5,8],
        [0,4,8],[2,4,6]
    ];

    for (const combo of wins) {
        const [a,b,c] = combo;

        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return {
                winner: board[a],
                line: combo
            };
        }
    }

    return null;
}

// ---------------- SOCKET.IO ----------------
io.on("connection", (socket) => {

    socket.user = null;

    // ---------- AUTH ----------
    socket.on("signup", async ({ username, password }, cb) => {
        if (users[username]) return cb({ ok:false, error:"Username exists" });

        users[username] = {
            password: await bcrypt.hash(password, 10)
        };

        saveUsers(users);
        socket.user = username;

        cb({ ok:true });
    });

    socket.on("login", async ({ username, password }, cb) => {
        const user = users[username];
        if (!user) return cb({ ok:false, error:"User not found" });

        const ok = await bcrypt.compare(password, user.password);
        if (!ok) return cb({ ok:false, error:"Wrong password" });

        socket.user = username;
        cb({ ok:true });
    });

    // ---------- CHAT ----------
    socket.on("chatMessage", (msg) => {
        if (!socket.user) return;

        io.emit("chatMessage", {
            user: socket.user,
            msg
        });
    });

    // ---------- QUEUE ----------
    socket.on("joinQueue", () => {
        if (queue.includes(socket)) return;

        queue.push(socket);

        if (queue.length < 2) return;

        const p1 = queue.shift();
        const p2 = queue.shift();

        const roomId = "room_" + Date.now();

        rooms[roomId] = {
            board: Array(9).fill(null),
            players: [p1.id, p2.id],
            turn: "X"
        };

        p1.join(roomId);
        p2.join(roomId);

        p1.roomId = roomId;
        p2.roomId = roomId;

        io.to(roomId).emit("matchFound");
        io.to(roomId).emit("gameState", rooms[roomId]);
    });

    // ---------- GAME MOVES ----------
    socket.on("makeMove", (index) => {
        const roomId = socket.roomId;
        const room = rooms[roomId];
        if (!room) return;

        const playerIndex = room.players.indexOf(socket.id);
        const symbol = playerIndex === 0 ? "X" : "O";

        if (room.turn !== symbol) return;
        if (room.board[index]) return;

        room.board[index] = symbol;

        // ---------------- WIN CHECK ----------------
        const result = checkWinner(room.board);

        if (result) {
            io.to(roomId).emit("gameState", room);

            setTimeout(() => {
                io.to(roomId).emit("gameOver", {
                    winner: result.winner,
                    line: result.line,
                    draw: false
                });
            }, 100);

            return;
        }

        // ---------------- DRAW CHECK ----------------
        const isDraw = room.board.every(cell => cell !== null);

        if (isDraw) {
            io.to(roomId).emit("gameState", room);

            setTimeout(() => {
                io.to(roomId).emit("gameOver", {
                    winner: "Draw",
                    line: null,
                    draw: true
                });
            }, 100);

            return;
        }

        // ---------------- SWITCH TURN ----------------
        room.turn = room.turn === "X" ? "O" : "X";

        io.to(roomId).emit("gameState", room);
    });
});

server.listen(3000, () => {
    console.log("Server running on http://localhost:3000");
});