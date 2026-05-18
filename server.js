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

function loadUsers() {
    if (!fs.existsSync(USERS_FILE)) return {};
    return JSON.parse(fs.readFileSync(USERS_FILE));
}

function saveUsers(users) {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

let users = loadUsers();

for (const u in users) {
    if (!users[u].stats) {
        users[u].stats = {
            ttt: { played: 0, wins: 0, losses: 0, draws: 0 }
        };
    }
}

const queue = [];
const rooms = {};

const socketToUser = {};
const userToSocket = {};
const socketToRoom = {};
const disconnectTimers = {};

function checkWinner(board) {
    const wins = [
        [0,1,2],[3,4,5],[6,7,8],
        [0,3,6],[1,4,7],[2,5,8],
        [0,4,8],[2,4,6]
    ];

    for (const c of wins) {
        const [a,b,c2] = c;
        if (board[a] && board[a] === board[b] && board[a] === board[c2]) {
            return { winner: board[a], line: c };
        }
    }
    return null;
}

function addStat(user, type) {
    if (!users[user]) return;

    const s = users[user].stats.ttt;

    if (type === "win") s.wins++;
    if (type === "loss") s.losses++;
    if (type === "draw") s.draws++;

    s.played++;
    saveUsers(users);
}

io.on("connection", (socket) => {

    socket.user = null;

    // AUTH
    socket.on("signup", async ({ username, password }, cb) => {
        if (users[username]) return cb({ ok:false });

        users[username] = {
            password: await bcrypt.hash(password, 10),
            stats: { ttt: { played: 0, wins: 0, losses: 0, draws: 0 } }
        };

        saveUsers(users);

        socket.user = username;
        socketToUser[socket.id] = username;
        userToSocket[username] = socket.id;

        cb({ ok:true });
    });

    socket.on("login", async ({ username, password }, cb) => {
        const u = users[username];
        if (!u) return cb({ ok:false });

        const ok = await bcrypt.compare(password, u.password);
        if (!ok) return cb({ ok:false });

        socket.user = username;
        socketToUser[socket.id] = username;
        userToSocket[username] = socket.id;

        // cancel disconnect timer if reconnecting
        const roomId = socketToRoom[socket.id];

        if (roomId && disconnectTimers[roomId]) {
            clearInterval(disconnectTimers[roomId]);
            delete disconnectTimers[roomId];

            const room = rooms[roomId];
            if (room) {
                const opponent = room.players.find(p => p.id !== socket.id);
                if (opponent) {
                    io.to(opponent.id).emit("opponentReconnected");
                }
            }
        }

        cb({ ok:true });
    });

    // CHAT
    socket.on("chatMessage", (msg) => {
        if (!socket.user) return;

        io.emit("chatMessage", {
            user: socket.user,
            msg
        });
    });

    // LEADERBOARD
    socket.on("getLeaderboard", () => {
        const leaderboard = Object.entries(users)
            .map(([name, data]) => ({
                user: name,
                wins: data.stats?.ttt?.wins || 0,
                losses: data.stats?.ttt?.losses || 0,
                draws: data.stats?.ttt?.draws || 0,
                played: data.stats?.ttt?.played || 0
            }))
            .sort((a, b) => b.wins - a.wins);

        socket.emit("leaderboardData", leaderboard);
    });

    // QUEUE
    socket.on("joinQueue", () => {
        if (!socket.user) return;
        if (queue.includes(socket)) return;

        queue.push(socket);

        if (queue.length < 2) return;

        const p1 = queue.shift();
        const p2 = queue.shift();

        const roomId = "room_" + Date.now();

        rooms[roomId] = {
            board: Array(9).fill(null),
            players: [
                { id: p1.id, user: p1.user },
                { id: p2.id, user: p2.user }
            ],
            turn: "X"
        };

        p1.join(roomId);
        p2.join(roomId);

        p1.roomId = roomId;
        p2.roomId = roomId;

        socketToRoom[p1.id] = roomId;
        socketToRoom[p2.id] = roomId;

        io.to(roomId).emit("matchFound");
        io.to(roomId).emit("gameState", rooms[roomId]);
    });

    // MOVE
    socket.on("makeMove", (i) => {
        const room = rooms[socket.roomId];
        if (!room) return;

        const idx = room.players.findIndex(p => p.id === socket.id);
        if (idx === -1) return;

        const symbol = idx === 0 ? "X" : "O";

        if (room.turn !== symbol) return;
        if (room.board[i]) return;

        room.board[i] = symbol;

        const result = checkWinner(room.board);

        if (result) {
            io.to(socket.roomId).emit("gameState", room);

            setTimeout(() => {
                const p1 = room.players[0].user;
                const p2 = room.players[1].user;

                const winUser = result.winner === "X" ? p1 : p2;
                const loseUser = result.winner === "X" ? p2 : p1;

                addStat(winUser, "win");
                addStat(loseUser, "loss");

                io.to(socket.roomId).emit("gameOver", {
                    winner: result.winner,
                    line: result.line
                });
            }, 100);

            return;
        }

        const draw = room.board.every(c => c !== null);

        if (draw) {
            io.to(socket.roomId).emit("gameState", room);

            setTimeout(() => {
                const p1 = room.players[0].user;
                const p2 = room.players[1].user;

                addStat(p1, "draw");
                addStat(p2, "draw");

                io.to(socket.roomId).emit("gameOver", {
                    winner: "Draw",
                    line: null
                });
            }, 100);

            return;
        }

        room.turn = room.turn === "X" ? "O" : "X";
        io.to(socket.roomId).emit("gameState", room);
    });

    // DISCONNECT WITH 5 SECOND GRACE
    socket.on("disconnect", () => {

        const user = socketToUser[socket.id];
        const roomId = socketToRoom[socket.id];

        delete socketToUser[socket.id];
        delete socketToRoom[socket.id];

        if (!user || !roomId) return;

        const room = rooms[roomId];
        if (!room) return;

        const opponent = room.players.find(p => p.id !== socket.id);
        if (!opponent) return;

        let timeLeft = 5;

        io.to(opponent.id).emit("opponentDisconnected", { timeLeft });

        disconnectTimers[roomId] = setInterval(() => {

            timeLeft--;

            io.to(opponent.id).emit("opponentDisconnectedTick", {
                timeLeft
            });

            if (timeLeft <= 0) {
                clearInterval(disconnectTimers[roomId]);
                delete disconnectTimers[roomId];

                addStat(opponent.user, "win");
                addStat(user, "loss");

                io.to(opponent.id).emit("gameOver", {
                    winner: opponent.id === room.players[0].id ? "X" : "O",
                    line: null,
                    disconnected: true
                });

                delete rooms[roomId];
            }

        }, 100);

        const idx = queue.findIndex(s => s.id === socket.id);
        if (idx !== -1) queue.splice(idx, 1);
    });

});

server.listen(3000, () => {
    console.log("running on http://localhost:3000");
});