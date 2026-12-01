"use strict";

// ==========================================
// 1. CANVAS INITIALIZATION
// ==========================================

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

if (!ctx) {
    throw new Error("Canvas is not supported by this browser.");
}

const GAME_CONFIG = {
    width: 1200,
    height: 650,
    spawnInterval: 8,
    maxActiveTrains: 3
};

const game = {
    lastTime: 0,
    deltaTime: 0,
    elapsedTime: 0,
    spawnTimer: 0,
    nextTrainId: 4,
    deliveredTrains: 0,
    totalSpawned: 3,
    activeTrainCount: 0,
    running: true
};

// ==========================================
// 2. RAILWAY NETWORK
// ==========================================

const railway = {
    horizontalTracks: [220, 450],
    verticalTracks: [300, 600, 900],

    stations: [
        { name: "North Station", x: 105, y: 145 },
        { name: "Central Station", x: 475, y: 480 },
        { name: "South Station", x: 1000, y: 145 }
    ],

    trees: [
        [60, 65], [200, 80], [390, 80],
        [500, 90], [720, 80], [1080, 85],
        [1140, 320], [100, 350], [450, 570],
        [760, 560], [1080, 550], [1130, 100]
    ],

    bushes: [
        [250, 130], [390, 330], [730, 150],
        [1040, 350], [160, 540], [650, 520],
        [1100, 420]
    ]
};

// ==========================================
// 3. JUNCTION AND SIGNAL CONTROLS
// ==========================================

const junction = {
    id: "J1",

    x: 900,
    y: 220,

    // horizontal or vertical
    selectedRoute: "horizontal",

    // true = green, false = red
    signalGreen: true,

    // Train currently occupying the junction
    occupiedBy: null,

    // Reverse the next train that safely reaches it
    reverseNextTrain: false,

    safetyRadius: 50,
    releaseRadius: 70
};

// Canvas control positions
const controls = {
    panel: {
        x: 890,
        y: 20,
        width: 285,
        height: 155
    },

    horizontal: {
        x: 910,
        y: 75,
        width: 105,
        height: 32
    },

    vertical: {
        x: 1030,
        y: 75,
        width: 105,
        height: 32
    },

    signal: {
        x: 925,
        y: 125,
        radius: 13
    },

    reverse: {
        x: 1000,
        y: 112,
        width: 145,
        height: 32
    }
};

// ==========================================
// 4. TRAIN ROUTES
// ==========================================

const routes = [
    {
        id: "ROUTE-01",
        name: "North Express",
        orientation: "horizontal",
        startX: 100,
        startY: 220,
        endX: 1120,
        endY: 220,
        direction: 1,
        speed: 105,
        type: "express",
        color: "#c93636",
        darkColor: "#812323"
    },

    {
        id: "ROUTE-02",
        name: "Central Passenger",
        orientation: "vertical",
        startX: 900,
        startY: 100,
        endX: 900,
        endY: 560,
        direction: 1,
        speed: 80,
        type: "passenger",
        color: "#277ac4",
        darkColor: "#174a7b"
    },

    {
        id: "ROUTE-03",
        name: "South Cargo",
        orientation: "horizontal",
        startX: 100,
        startY: 450,
        endX: 1120,
        endY: 450,
        direction: 1,
        speed: 65,
        type: "cargo",
        color: "#e5a329",
        darkColor: "#996716"
    }
];

let trains = [];

// ==========================================
// 5. CREATE TRAIN
// ==========================================

function createTrain(route) {
    const trainNumber = String(game.nextTrainId).padStart(2, "0");

    const train = {
        id: `T${trainNumber}`,
        routeId: route.id,
        routeName: route.name,

        x: route.startX,
        y: route.startY,

        orientation: route.orientation,
        direction: route.direction,

        startX: route.startX,
        startY: route.startY,
        endX: route.endX,
        endY: route.endY,

        speed: route.speed,

        color: route.color,
        darkColor: route.darkColor,

        width: 48,
        height: 25,

        active: true,
        delivered: false,

        // Prevent repeated direction changes
        reverseUsed: false
    };

    game.nextTrainId++;

    return train;
}

// ==========================================
// 6. INITIALIZE TRAINS
// ==========================================

function initializeTrains() {
    trains = [];

    routes.forEach(route => {
        trains.push(createTrain(route));
    });

    updateTrainCount();
}

// ==========================================
// 7. SPAWN TRAINS
// ==========================================

function spawnTrain() {
    const activeCount = trains.filter(train => train.active).length;

    if (activeCount >= GAME_CONFIG.maxActiveTrains) {
        return;
    }

    const availableRoute = routes.find(route => {
        return !trains.some(train =>
            train.active && train.routeId === route.id
        );
    });

    if (!availableRoute) {
        return;
    }

    const newTrain = createTrain(availableRoute);

    trains.push(newTrain);
    game.totalSpawned++;

    console.log(`${newTrain.id} spawned on ${availableRoute.name}`);
}

function updateTrainSpawning(deltaTime) {
    game.spawnTimer += deltaTime;

    if (game.spawnTimer >= GAME_CONFIG.spawnInterval) {
        game.spawnTimer = 0;
        spawnTrain();
    }
}

// ==========================================
// 8. CANVAS RESIZING
// ==========================================

function resizeCanvas() {
    const containerWidth = canvas.parentElement.clientWidth;
    const scale = Math.min(containerWidth / GAME_CONFIG.width, 1);

    canvas.style.width = `${GAME_CONFIG.width * scale}px`;
    canvas.style.height = `${GAME_CONFIG.height * scale}px`;
}

function configureCanvas() {
    canvas.width = GAME_CONFIG.width;
    canvas.height = GAME_CONFIG.height;

    resizeCanvas();
}

// ==========================================
// 9. INITIALIZE GAME
// ==========================================

function initializeGame() {
    configureCanvas();
    initializeTrains();

    requestAnimationFrame(gameLoop);
}

// ==========================================
// 10. GAME UPDATE
// ==========================================

function update(deltaTime) {
    game.elapsedTime += deltaTime;

    updateTrainMovement(deltaTime);
    updateTrainSpawning(deltaTime);
    updateTrainCount();
}

// ==========================================
// 11. JUNCTION SAFETY CHECKS
// ==========================================

function getTrainDistanceToJunction(train) {
    if (train.orientation === "horizontal") {
        return (junction.x - train.x) * train.direction;
    }

    return (junction.y - train.y) * train.direction;
}

function isTrainAllowedAtJunction(train) {
    if (!junction.signalGreen) {
        return false;
    }

    if (junction.selectedRoute !== train.orientation) {
        return false;
    }

    if (
        junction.occupiedBy !== null &&
        junction.occupiedBy !== train.id
    ) {
        return false;
    }

    return true;
}

function stopTrainBeforeJunction(train) {
    const stopDistance = junction.safetyRadius;

    if (train.orientation === "horizontal") {
        train.x = junction.x - train.direction * stopDistance;
        train.y = junction.y;
    } else {
        train.y = junction.y - train.direction * stopDistance;
        train.x = junction.x;
    }
}

// ==========================================
// 12. TRAIN MOVEMENT
// ==========================================

function updateTrainMovement(deltaTime) {
    trains.forEach(train => {
        if (!train.active) return;

        moveTrain(train, deltaTime);
        checkDestination(train);
    });

    updateJunctionOccupancy();
    removeDeliveredTrains();
}

function moveTrain(train, deltaTime) {
    const movement = train.speed * deltaTime;

    const distance = getTrainDistanceToJunction(train);

    // Check if this train is approaching the controlled junction.
    const approaching =
        distance > 0 &&
        distance <= junction.safetyRadius + movement;

    if (approaching && !isTrainAllowedAtJunction(train)) {
        stopTrainBeforeJunction(train);
        return;
    }

    // Keep trains aligned with their railway tracks.
    if (train.orientation === "horizontal") {
        train.y = junction.y === train.y ? train.y : train.startY;
        train.x += movement * train.direction;
    } else {
        train.x = train.startX;
        train.y += movement * train.direction;
    }

    // Reverse direction only after safely reaching the junction.
    if (
        junction.reverseNextTrain &&
        train.orientation === junction.selectedRoute &&
        !train.reverseUsed &&
        junction.occupiedBy === train.id &&
        Math.abs(distance) <= movement + 2
    ) {
        train.direction *= -1;
        train.reverseUsed = true;

        junction.reverseNextTrain = false;

        // The train now travels toward the opposite route endpoint.
        if (train.orientation === "horizontal") {
            train.endX = train.direction > 0
                ? Math.max(train.startX, train.endX)
                : Math.min(train.startX, train.endX);
        } else {
            train.endY = train.direction > 0
                ? Math.max(train.startY, train.endY)
                : Math.min(train.startY, train.endY);
        }

        console.log(`${train.id} changed direction at ${junction.id}`);
    }
}

// ==========================================
// 13. JUNCTION OCCUPANCY
// ==========================================

function updateJunctionOccupancy() {
    const occupyingTrain = trains.find(train => {
        if (!train.active) return false;

        const distance = train.orientation === "horizontal"
            ? Math.abs(train.x - junction.x)
            : Math.abs(train.y - junction.y);

        const onJunctionTrack =
            train.orientation === "horizontal"
                ? Math.abs(train.y - junction.y) < 5
                : Math.abs(train.x - junction.x) < 5;

        return onJunctionTrack && distance <= 28;
    });

    if (occupyingTrain) {
        if (
            junction.occupiedBy === null ||
            junction.occupiedBy === occupyingTrain.id
        ) {
            junction.occupiedBy = occupyingTrain.id;
        }
    }

    if (junction.occupiedBy !== null) {
        const currentTrain = trains.find(
            train => train.id === junction.occupiedBy && train.active
        );

        if (!currentTrain) {
            junction.occupiedBy = null;
        } else {
            const distance = currentTrain.orientation === "horizontal"
                ? Math.abs(currentTrain.x - junction.x)
                : Math.abs(currentTrain.y - junction.y);

            if (distance > junction.releaseRadius) {
                junction.occupiedBy = null;
            }
        }
    }
}

// ==========================================
// 14. DESTINATION DETECTION
// ==========================================

function checkDestination(train) {
    if (train.orientation === "horizontal") {
        if (
            train.direction > 0 &&
            train.x >= train.endX
        ) {
            deliverTrain(train);
        } else if (
            train.direction < 0 &&
            train.x <= train.startX
        ) {
            deliverTrain(train);
        }
    } else {
        if (
            train.direction > 0 &&
            train.y >= train.endY
        ) {
            deliverTrain(train);
        } else if (
            train.direction < 0 &&
            train.y <= train.startY
        ) {
            deliverTrain(train);
        }
    }
}

function deliverTrain(train) {
    train.active = false;
    train.delivered = true;

    if (junction.occupiedBy === train.id) {
        junction.occupiedBy = null;
    }

    game.deliveredTrains++;

    console.log(`${train.id} successfully delivered.`);
}

function removeDeliveredTrains() {
    trains = trains.filter(train => !train.delivered);
}

// ==========================================
// 15. TRAIN COUNT
// ==========================================

function updateTrainCount() {
    game.activeTrainCount = trains.filter(
        train => train.active
    ).length;
}

// ==========================================
// 16. DRAW BACKGROUND
// ==========================================

function drawBackground() {
    ctx.fillStyle = "#527c43";
    ctx.fillRect(0, 0, GAME_CONFIG.width, GAME_CONFIG.height);

    // Grass texture
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 1;

    for (let i = 0; i < 100; i++) {
        const x = (i * 137) % GAME_CONFIG.width;
        const y = (i * 83) % GAME_CONFIG.height;

        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 5, y - 4);
        ctx.stroke();
    }
}

// ==========================================
// 17. DRAW TRACKS
// ==========================================

function drawTracks() {
    railway.horizontalTracks.forEach(y => {
        drawHorizontalTrack(y);
    });

    railway.verticalTracks.forEach(x => {
        drawVerticalTrack(x);
    });
}

function drawHorizontalTrack(y) {
    ctx.fillStyle = "#484848";
    ctx.fillRect(0, y - 20, GAME_CONFIG.width, 40);

    ctx.fillStyle = "#b9b9b9";

    for (let x = 0; x < GAME_CONFIG.width; x += 30) {
        if (Math.abs(x - junction.x) < 65 && y === junction.y) {
            continue;
        }

        ctx.fillRect(x, y - 21, 7, 42);
    }

    ctx.fillStyle = "#d9d9d9";
    ctx.fillRect(0, y - 13, GAME_CONFIG.width, 4);
    ctx.fillRect(0, y + 9, GAME_CONFIG.width, 4);
}

function drawVerticalTrack(x) {
    ctx.fillStyle = "#484848";
    ctx.fillRect(x - 20, 0, 40, GAME_CONFIG.height);

    ctx.fillStyle = "#b9b9b9";

    for (let y = 0; y < GAME_CONFIG.height; y += 30) {
        if (Math.abs(y - junction.y) < 65 && x === junction.x) {
            continue;
        }

        ctx.fillRect(x - 21, y, 42, 7);
    }

    ctx.fillStyle = "#d9d9d9";
    ctx.fillRect(x - 13, 0, 4, GAME_CONFIG.height);
    ctx.fillRect(x + 9, 0, 4, GAME_CONFIG.height);
}

// ==========================================
// 18. DRAW TREES AND BUSHES
// ==========================================

function drawSurroundings() {
    railway.trees.forEach(([x, y]) => {
        drawTree(x, y);
    });

    railway.bushes.forEach(([x, y]) => {
        ctx.fillStyle = "#285d32";
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, Math.PI * 2);
        ctx.fill();
    });
}

function drawTree(x, y) {
    ctx.fillStyle = "#654321";
    ctx.fillRect(x - 4, y + 5, 8, 18);

    ctx.fillStyle = "#245b2b";
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#367d39";
    ctx.beginPath();
    ctx.arc(x - 5, y - 5, 9, 0, Math.PI * 2);
    ctx.fill();
}

// ==========================================
// 19. DRAW STATIONS
// ==========================================

function drawStations() {
    railway.stations.forEach(station => {
        ctx.fillStyle = "#f1f1f1";
        ctx.fillRect(station.x, station.y, 125, 42);

        ctx.fillStyle = "#34495e";
        ctx.fillRect(station.x + 8, station.y + 7, 109, 27);

        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 12px Arial";
        ctx.textAlign = "center";

        ctx.fillText(
            station.name,
            station.x + 62,
            station.y + 24
        );
    });
}

// ==========================================
// 20. DRAW JUNCTION
// ==========================================

function drawJunction() {
    const occupied = junction.occupiedBy !== null;

    // Junction base
    ctx.fillStyle = occupied ? "#b87918" : "#353535";
    ctx.fillRect(
        junction.x - 29,
        junction.y - 29,
        58,
        58
    );

    ctx.strokeStyle = occupied ? "#ffdf65" : "#bfc5c9";
    ctx.lineWidth = occupied ? 4 : 2;
    ctx.strokeRect(
        junction.x - 29,
        junction.y - 29,
        58,
        58
    );

    // Selected route highlight
    ctx.strokeStyle = junction.selectedRoute === "horizontal"
        ? "#45e5ff"
        : "#ffda55";

    ctx.lineWidth = 7;

    ctx.beginPath();

    if (junction.selectedRoute === "horizontal") {
        ctx.moveTo(junction.x - 24, junction.y);
        ctx.lineTo(junction.x + 24, junction.y);
    } else {
        ctx.moveTo(junction.x, junction.y - 24);
        ctx.lineTo(junction.x, junction.y + 24);
    }

    ctx.stroke();

    // Occupancy indicator
    ctx.fillStyle = occupied ? "#ffdf65" : "#d9e2e9";
    ctx.font = "bold 12px Arial";
    ctx.textAlign = "center";

    ctx.fillText(
        occupied
            ? `OCCUPIED: ${junction.occupiedBy}`
            : "J1 CLEAR",
        junction.x,
        junction.y - 42
    );

    // Signal pole
    ctx.fillStyle = "#222222";
    ctx.fillRect(junction.x + 38, junction.y - 35, 6, 48);

    // Signal lamp
    ctx.beginPath();
    ctx.arc(junction.x + 41, junction.y - 40, 11, 0, Math.PI * 2);

    ctx.fillStyle = junction.signalGreen ? "#27d65a" : "#e83e3e";
    ctx.fill();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
}

// ==========================================
// 21. DRAW TRAIN
// ==========================================

function drawTrains() {
    trains.forEach(train => {
        if (train.active) {
            drawTrain(train);
        }
    });
}

function drawTrain(train) {
    ctx.save();

    ctx.translate(train.x, train.y);

    if (train.orientation === "vertical") {
        ctx.rotate(Math.PI / 2);
    }

    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(-23, -9, 50, 25);

    // Train body
    ctx.fillStyle = train.darkColor;
    ctx.fillRect(-24, -12, 48, 24);

    ctx.fillStyle = train.color;
    ctx.fillRect(-21, -11, 42, 19);

    // Windows
    ctx.fillStyle = "#bdeaff";

    for (let x = -14; x <= 9; x += 12) {
        ctx.fillRect(x, -7, 8, 7);
    }

    // Wheels
    ctx.fillStyle = "#202020";

    ctx.beginPath();
    ctx.arc(-15, 12, 4, 0, Math.PI * 2);
    ctx.arc(15, 12, 4, 0, Math.PI * 2);
    ctx.fill();

    // Headlight
    ctx.fillStyle = "#fff4a3";

    ctx.beginPath();
    ctx.arc(train.direction > 0 ? 23 : -23, 0, 4, 0, Math.PI * 2);
    ctx.fill();

    // Train label
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 8px Arial";
    ctx.textAlign = "center";
    ctx.fillText(train.id, 0, 3);

    ctx.restore();
}

// ==========================================
// 22. DRAW CONTROL PANEL
// ==========================================

function drawControlPanel() {
    const p = controls.panel;

    ctx.fillStyle = "rgba(15, 29, 45, 0.96)";
    ctx.fillRect(p.x, p.y, p.width, p.height);

    ctx.strokeStyle = "#8ba5bd";
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x, p.y, p.width, p.height);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 15px Arial";
    ctx.textAlign = "left";
    ctx.fillText("RAILWAY CONTROL – J1", p.x + 14, p.y + 23);

    drawControlButton(
        controls.horizontal,
        "HORIZONTAL",
        junction.selectedRoute === "horizontal" ? "#087e9d" : "#45576a"
    );

    drawControlButton(
        controls.vertical,
        "VERTICAL",
        junction.selectedRoute === "vertical" ? "#a77b16" : "#45576a"
    );

    // Signal control
    ctx.fillStyle = junction.signalGreen ? "#27c65a" : "#d93636";
    ctx.beginPath();
    ctx.arc(
        controls.signal.x,
        controls.signal.y,
        controls.signal.radius,
        0,
        Math.PI * 2
    );
    ctx.fill();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px Arial";
    ctx.fillText(
        junction.signalGreen ? "GREEN SIGNAL" : "RED SIGNAL",
        947,
        129
    );

    drawControlButton(
        controls.reverse,
        junction.reverseNextTrain ? "REVERSE: ARMED" : "REVERSE NEXT",
        junction.reverseNextTrain ? "#a66b19" : "#45576a"
    );

    // Status text
    ctx.fillStyle = "#dce7f1";
    ctx.font = "10px Arial";

    const routeText = junction.selectedRoute.toUpperCase();

    ctx.fillText(
        `Selected: ${routeText}`,
        p.x + 14,
        p.y + 145
    );
}

function drawControlButton(button, text, color) {
    ctx.fillStyle = color;

    ctx.fillRect(
        button.x,
        button.y,
        button.width,
        button.height
    );

    ctx.strokeStyle = "#d7e2ed";
    ctx.lineWidth = 1;
    ctx.strokeRect(
        button.x,
        button.y,
        button.width,
        button.height
    );

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 10px Arial";
    ctx.textAlign = "center";

    ctx.fillText(
        text,
        button.x + button.width / 2,
        button.y + 20
    );
}

// ==========================================
// 23. DRAW GAME INFORMATION
// ==========================================

function drawGameInformation() {
    ctx.fillStyle = "rgba(15, 29, 45, 0.88)";
    ctx.fillRect(15, 15, 250, 112);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 15px Arial";
    ctx.textAlign = "left";

    ctx.fillText("G0084 TRAIN NETWORK", 28, 39);

    ctx.font = "12px Arial";
    ctx.fillText(`Active Trains: ${game.activeTrainCount}`, 28, 63);
    ctx.fillText(`Delivered: ${game.deliveredTrains}`, 28, 83);
    ctx.fillText(`Total Spawned: ${game.totalSpawned}`, 28, 103);
}

// ==========================================
// 24. DRAW LEGEND
// ==========================================

function drawLegend() {
    ctx.fillStyle = "rgba(15, 29, 45, 0.9)";
    ctx.fillRect(15, 590, 470, 43);

    ctx.font = "11px Arial";
    ctx.textAlign = "left";

    ctx.fillStyle = "#c93636";
    ctx.fillText("● Express", 28, 616);

    ctx.fillStyle = "#277ac4";
    ctx.fillText("● Passenger", 125, 616);

    ctx.fillStyle = "#e5a329";
    ctx.fillText("● Cargo", 240, 616);

    ctx.fillStyle = "#ffffff";
    ctx.fillText("Click controls to manage J1", 325, 616);
}

// ==========================================
// 25. DRAW EVERYTHING
// ==========================================

function draw() {
    ctx.clearRect(
        0,
        0,
        GAME_CONFIG.width,
        GAME_CONFIG.height
    );

    drawBackground();
    drawSurroundings();
    drawTracks();
    drawStations();
    drawJunction();
    drawTrains();
    drawControlPanel();
    drawGameInformation();
    drawLegend();
}

// ==========================================
// 26. MOUSE INTERACTION
// ==========================================

function isInsideButton(mouseX, mouseY, button) {
    return (
        mouseX >= button.x &&
        mouseX <= button.x + button.width &&
        mouseY >= button.y &&
        mouseY <= button.y + button.height
    );
}

function handleCanvasClick(event) {
    const rect = canvas.getBoundingClientRect();

    // Convert browser coordinates into Canvas coordinates.
    const scaleX = GAME_CONFIG.width / rect.width;
    const scaleY = GAME_CONFIG.height / rect.height;

    const mouseX = (event.clientX - rect.left) * scaleX;
    const mouseY = (event.clientY - rect.top) * scaleY;

    // Horizontal route selection
    if (isInsideButton(mouseX, mouseY, controls.horizontal)) {
        junction.selectedRoute = "horizontal";
        console.log("J1 route selected: Horizontal");
        return;
    }

    // Vertical route selection
    if (isInsideButton(mouseX, mouseY, controls.vertical)) {
        junction.selectedRoute = "vertical";
        console.log("J1 route selected: Vertical");
        return;
    }

    // Signal switching
    const signalDistance = Math.hypot(
        mouseX - controls.signal.x,
        mouseY - controls.signal.y
    );

    if (signalDistance <= controls.signal.radius + 8) {
        junction.signalGreen = !junction.signalGreen;

        console.log(
            junction.signalGreen
                ? "J1 signal changed to GREEN"
                : "J1 signal changed to RED"
        );

        return;
    }

    // Direction change control
    if (isInsideButton(mouseX, mouseY, controls.reverse)) {
        if (junction.occupiedBy !== null) {
            console.log("Wait until the junction is clear.");
            return;
        }

        if (!junction.signalGreen) {
            console.log("Set the signal to GREEN before arming reverse.");
            return;
        }

        junction.reverseNextTrain = !junction.reverseNextTrain;

        console.log(
            junction.reverseNextTrain
                ? "Reverse direction armed."
                : "Reverse direction cancelled."
        );

        return;
    }

    // Clicking the junction itself gives feedback.
    const junctionDistance = Math.hypot(
        mouseX - junction.x,
        mouseY - junction.y
    );

    if (junctionDistance <= 40) {
        console.log(
            junction.occupiedBy
                ? `Junction occupied by ${junction.occupiedBy}`
                : "Junction J1 is clear."
        );
    }
}

canvas.addEventListener("click", handleCanvasClick);

// ==========================================
// 27. GAME LOOP
// ==========================================

function gameLoop(timestamp) {
    if (!game.running) return;

    if (game.lastTime === 0) {
        game.lastTime = timestamp;
    }

    game.deltaTime = (timestamp - game.lastTime) / 1000;

    // Prevent unusually large frame jumps.
    game.deltaTime = Math.min(game.deltaTime, 0.05);

    game.lastTime = timestamp;

    update(game.deltaTime);
    draw();

    requestAnimationFrame(gameLoop);
}

// ==========================================
// 28. WINDOW RESIZE
// ==========================================

window.addEventListener("resize", resizeCanvas);

// ==========================================
// 29. START GAME
// ==========================================

window.addEventListener("DOMContentLoaded", () => {
    try {
        initializeGame();
        console.log("G0084 Phase 5 initialized successfully.");
    } catch (error) {
        console.error("Game initialization failed:", error);
    }
});