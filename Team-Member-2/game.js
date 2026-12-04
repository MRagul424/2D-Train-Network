
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const CELL = 40;
const COLS = 15;
const ROWS = 10;

let currentLevel = 1;
let score = 0;

let player = { x: 1, y: 1 };
let exitPoint = { x: 13, y: 8 };

let gameRunning = false;
let movementLocked = false;

let mazeWalls = [];
let movingWall = null;

let gameTimer = null;
let signalTimer = null;
let lockTimer = null;

let elapsedSeconds = 0;
let remainingSeconds = 90;

const level1Walls = [
    [3, 2], [4, 2], [5, 2],
    [8, 2], [9, 2], [10, 2],
    [3, 4], [4, 4], [5, 4],
    [9, 5], [10, 5], [11, 5],
    [5, 7], [6, 7], [7, 7]
];

const level2Walls = [
    [2, 2], [3, 2], [4, 2],
    [7, 2], [8, 2], [9, 2],
    [4, 4], [5, 4], [6, 4],
    [10, 4], [11, 4],
    [2, 6], [3, 6], [4, 6],
    [8, 7], [9, 7], [10, 7]
];

const welcomeScreen = document.getElementById("welcome-screen");
const levelScreen = document.getElementById("level-screen");
const gameScreen = document.getElementById("game-screen");
const resultScreen = document.getElementById("result-screen");

function showScreen(screen) {
    [welcomeScreen, levelScreen, gameScreen, resultScreen].forEach(item => {
        item.classList.add("hidden");
    });

    screen.classList.remove("hidden");
}

function showLevelSelect() {
    clearGameTimers();
    gameRunning = false;
    showScreen(levelScreen);
}

function goHome() {
    clearGameTimers();
    gameRunning = false;
    movementLocked = false;
    showScreen(welcomeScreen);
}

function clearGameTimers() {
    clearInterval(gameTimer);
    clearInterval(signalTimer);
    clearTimeout(lockTimer);

    gameTimer = null;
    signalTimer = null;
    lockTimer = null;
}

function createMaze() {
    mazeWalls = [];

    for (let x = 0; x < COLS; x++) {
        mazeWalls.push([x, 0]);
        mazeWalls.push([x, ROWS - 1]);
    }

    for (let y = 1; y < ROWS - 1; y++) {
        mazeWalls.push([0, y]);
        mazeWalls.push([COLS - 1, y]);
    }

    const selectedWalls = currentLevel === 1 ? level1Walls : level2Walls;

    selectedWalls.forEach(wall => mazeWalls.push([...wall]));
    movingWall = null;
}

function isWall(x, y) {
    return mazeWalls.some(wall => wall[0] === x && wall[1] === y);
}

function isBlocked(x, y, extraWall = null) {
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return true;
    if (isWall(x, y)) return true;

    if (movingWall && movingWall.x === x && movingWall.y === y) {
        return true;
    }

    if (extraWall && extraWall.x === x && extraWall.y === y) {
        return true;
    }

    return false;
}

function isExitReachable(extraWall = null) {
    const queue = [{ x: player.x, y: player.y }];
    const visited = new Set([`${player.x},${player.y}`]);

    while (queue.length) {
        const point = queue.shift();

        if (point.x === exitPoint.x && point.y === exitPoint.y) {
            return true;
        }

        const directions = [
            [0, -1], [0, 1], [-1, 0], [1, 0]
        ];

        directions.forEach(([dx, dy]) => {
            const nx = point.x + dx;
            const ny = point.y + dy;
            const key = `${nx},${ny}`;

            if (!visited.has(key) && !isBlocked(nx, ny, extraWall)) {
                visited.add(key);
                queue.push({ x: nx, y: ny });
            }
        });
    }

    return false;
}

function startGame(level) {
    clearGameTimers();

    currentLevel = level;
    score = 0;

    player = { x: 1, y: 1 };
    exitPoint = { x: 13, y: 8 };

    elapsedSeconds = 0;
    remainingSeconds = 90;

    movementLocked = false;
    gameRunning = true;

    createMaze();

    showScreen(gameScreen);
    updateHUD();
    drawMaze();

    document.getElementById("signal-message").textContent = "";
    document.getElementById("shift-message").textContent = "";

    gameTimer = setInterval(() => {
        if (!gameRunning) return;

        if (currentLevel === 1) {
            elapsedSeconds++;
        } else {
            remainingSeconds--;

            if (remainingSeconds <= 0) {
                remainingSeconds = 0;
                updateHUD();
                endGame(false);
                return;
            }
        }

        updateHUD();
    }, 1000);

    signalTimer = setInterval(() => {
        if (gameRunning) triggerAlienSignal();
    }, currentLevel === 1 ? 10000 : 6000);
}

function restartGame() {
    startGame(currentLevel);
}

// KEYBOARD CONTROLS

document.addEventListener("keydown", event => {
    if (!gameRunning || movementLocked) return;

    const key = event.key.toLowerCase();

    const controls = {
        arrowup: [0, -1],
        w: [0, -1],
        arrowdown: [0, 1],
        s: [0, 1],
        arrowleft: [-1, 0],
        a: [-1, 0],
        arrowright: [1, 0],
        d: [1, 0]
    };

    if (!controls[key]) return;

    event.preventDefault();

    const [dx, dy] = controls[key];
    movePlayer(dx, dy);
});

// KEYBOARD AND TOUCH BOTH USE THIS FUNCTION

function movePlayer(dx, dy) {
    if (!gameRunning || movementLocked) return;

    const nx = player.x + dx;
    const ny = player.y + dy;

    if (isBlocked(nx, ny)) return;

    player.x = nx;
    player.y = ny;

    score += 10;

    updateHUD();
    drawMaze();

    if (player.x === exitPoint.x && player.y === exitPoint.y) {
        score += 100;
        updateHUD();

        if (currentLevel === 1) {
            completeLevelOne();
        } else {
            endGame(true);
        }
    }
}

// ALIEN SIGNAL

function triggerAlienSignal() {
    if (!gameRunning) return;

    movementLocked = true;

    document.getElementById("signal-message").textContent =
        "🚨 ALIEN SIGNAL DETECTED!";

    document.getElementById("shift-message").textContent =
        "Maze walls are shifting...";

    shiftMazeWall();

    clearTimeout(lockTimer);

    lockTimer = setTimeout(() => {
        movementLocked = false;

        if (gameRunning) {
            document.getElementById("signal-message").textContent = "";
            document.getElementById("shift-message").textContent =
                "You can move now!";
        }
    }, 2000);
}

function shiftMazeWall() {
    const candidates = [];

    for (let y = 1; y < ROWS - 1; y++) {
        for (let x = 1; x < COLS - 1; x++) {
            if (
                !isWall(x, y) &&
                !(x === player.x && y === player.y) &&
                !(x === exitPoint.x && y === exitPoint.y)
            ) {
                candidates.push({ x, y });
            }
        }
    }

    candidates.sort(() => Math.random() - 0.5);

    for (const candidate of candidates) {
        if (isExitReachable(candidate)) {
            movingWall = candidate;
            drawMaze();
            return;
        }
    }
}

// LEVEL COMPLETION

function completeLevelOne() {
    if (!gameRunning) return;

    clearGameTimers();
    gameRunning = false;

    showResult(
        "🎉",
        "LEVEL 1 COMPLETED!",
        "Great job! You escaped the first alien maze.",
        "GO TO LEVEL 2",
        () => startGame(2)
    );
}

function endGame(won) {
    if (!gameRunning) return;

    clearGameTimers();
    gameRunning = false;
    movementLocked = false;

    if (won) {
        showResult(
            "🏆",
            "YOU WIN!",
            "Amazing! You escaped the alien maze.",
            "PLAY AGAIN",
            () => startGame(1)
        );
    } else {
        showResult(
            "👾",
            "GAME OVER",
            "Time is over! Try the maze again.",
            "RETRY LEVEL",
            () => startGame(currentLevel)
        );
    }
}

function showResult(icon, title, message, buttonText, action) {
    document.getElementById("result-icon").textContent = icon;
    document.getElementById("result-title").textContent = title;
    document.getElementById("result-message").textContent = message;

    document.getElementById("final-score").textContent = score;
    document.getElementById("final-level").textContent = currentLevel;

    const totalTime = currentLevel === 1
        ? elapsedSeconds
        : 90 - remainingSeconds;

    document.getElementById("final-time").textContent = formatTime(totalTime);

    const actionButton = document.getElementById("result-action");
    actionButton.textContent = buttonText;
    actionButton.onclick = action;

    showScreen(resultScreen);
}

function updateHUD() {
    document.getElementById("level-display").textContent = "LEVEL " + currentLevel;
    document.getElementById("score").textContent = score;

    document.getElementById("timer").textContent =
        currentLevel === 1
            ? formatTime(elapsedSeconds)
            : formatTime(remainingSeconds);
}

function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;

    return String(minutes).padStart(2, "0") + ":" +
           String(secs).padStart(2, "0");
}

// DRAW MAZE

function drawMaze() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#080d24";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            ctx.strokeStyle = "rgba(100,150,255,0.15)";
            ctx.strokeRect(x * CELL, y * CELL, CELL, CELL);
        }
    }

    mazeWalls.forEach(wall => {
        drawCell(wall[0], wall[1], "#34466e");
    });

    if (movingWall) {
        drawCell(movingWall.x, movingWall.y, "#ff8c32");

        ctx.fillStyle = "white";
        ctx.font = "22px Arial";
        ctx.textAlign = "center";

        ctx.fillText(
            "✦",
            movingWall.x * CELL + CELL / 2,
            movingWall.y * CELL + 29
        );
    }

    drawCell(exitPoint.x, exitPoint.y, "#19c979");

    ctx.fillStyle = "white";
    ctx.font = "23px Arial";
    ctx.textAlign = "center";

    ctx.fillText(
        "🚪",
        exitPoint.x * CELL + CELL / 2,
        exitPoint.y * CELL + 29
    );

    ctx.fillStyle = "#53e5ff";
    ctx.beginPath();

    ctx.arc(
        player.x * CELL + CELL / 2,
        player.y * CELL + CELL / 2,
        14,
        0,
        Math.PI * 2
    );

    ctx.fill();

    ctx.strokeStyle = "white";
    ctx.lineWidth = 2;
    ctx.stroke();
}

function drawCell(x, y, color) {
    ctx.fillStyle = color;

    ctx.fillRect(
        x * CELL + 2,
        y * CELL + 2,
        CELL - 4,
        CELL - 4
    );
}

// INITIAL SCREEN

clearGameTimers();
gameRunning = false;
showScreen(welcomeScreen);
