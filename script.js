
"use strict";

/* =========================================
   G0084: TRAIN NETWORK
   PHASE 4 - TRAIN MOVEMENT SYSTEM
========================================= */


/* =========================================
   1. CANVAS INITIALIZATION
========================================= */

const canvas = document.getElementById("gameCanvas");

if (!canvas) {
    throw new Error("Game Canvas not found!");
}

const ctx = canvas.getContext("2d");

if (!ctx) {
    throw new Error("Canvas 2D context is not supported!");
}


/* =========================================
   2. GAME CONFIGURATION
========================================= */

const GAME_CONFIG = {
    width: 1200,
    height: 650,
    backgroundColor: "#527c43",

    spawnInterval: 8,
    maxActiveTrains: 3
};


/* =========================================
   3. GAME STATE
========================================= */

const game = {
    running: false,
    lastTime: 0,
    deltaTime: 0,
    elapsedTime: 0,
    frameCount: 0,

    spawnTimer: 0,
    nextTrainId: 4,

    deliveredTrains: 0,
    totalSpawned: 3
};


/* =========================================
   4. RAILWAY NETWORK
========================================= */

const railway = {

    horizontalTracks: [220, 450],

    verticalTracks: [300, 600, 900],

    stations: [
        { name: "NORTH STATION", x: 105, y: 145 },
        { name: "CENTRAL STATION", x: 475, y: 480 },
        { name: "SOUTH STATION", x: 1000, y: 145 }
    ],

    trees: [
        [60, 100], [220, 100], [420, 100],
        [760, 100], [1100, 100],
        [100, 350], [450, 350], [760, 350],
        [1100, 350],
        [60, 550], [220, 560], [430, 560],
        [780, 560], [1080, 560]
    ],

    bushes: [
        [160, 310], [500, 100], [700, 310],
        [1050, 310], [400, 550], [1100, 540]
    ]

};


/* =========================================
   5. ROUTE CONFIGURATION
========================================= */

// All routes use the existing railway track
// center coordinates.

const routes = [

    {
        id: "ROUTE-01",
        name: "North Express Route",
        orientation: "horizontal",

        startX: 100,
        startY: 220,

        destinationX: 1120,
        destinationY: 220,

        direction: 1,
        trainType: "express",
        speed: 105,

        primaryColor: "#c93636",
        secondaryColor: "#8e2020",
        windowColor: "#a8e5f5"
    },

    {
        id: "ROUTE-02",
        name: "Central Vertical Route",
        orientation: "vertical",

        startX: 900,
        startY: 100,

        destinationX: 900,
        destinationY: 560,

        direction: 1,
        trainType: "passenger",
        speed: 80,

        primaryColor: "#277ac4",
        secondaryColor: "#164e83",
        windowColor: "#b5e9fa"
    },

    {
        id: "ROUTE-03",
        name: "South Cargo Route",
        orientation: "horizontal",

        startX: 100,
        startY: 450,

        destinationX: 1120,
        destinationY: 450,

        direction: 1,
        trainType: "cargo",
        speed: 65,

        primaryColor: "#e5a329",
        secondaryColor: "#a56b13",
        windowColor: "#b8e5ee"
    }

];


/* =========================================
   6. TRAIN DATA
========================================= */

const trains = [];


/* =========================================
   7. INITIAL TRAIN SPAWNING
========================================= */

function createTrain(route) {

    return {

        id: "T" + String(game.nextTrainId++).padStart(2, "0"),

        name: route.trainType.toUpperCase(),

        type: route.trainType,

        routeId: route.id,

        x: route.startX,
        y: route.startY,

        orientation: route.orientation,

        direction: route.direction,

        destinationX: route.destinationX,
        destinationY: route.destinationY,

        length: 108,
        width: 34,

        speed: route.speed,

        primaryColor: route.primaryColor,
        secondaryColor: route.secondaryColor,
        windowColor: route.windowColor,

        active: true,

        delivered: false

    };

}


function initializeTrains() {

    routes.forEach(route => {

        const train = createTrain(route);

        trains.push(train);

    });

    game.totalSpawned = trains.length;

}


/* =========================================
   8. SPAWN SYSTEM
========================================= */

function spawnTrain() {

    if (trains.filter(train => train.active).length >=
        GAME_CONFIG.maxActiveTrains) {

        return;

    }

    // Find a route that does not currently
    // have an active train.

    const availableRoute = routes.find(route => {

        return !trains.some(train =>
            train.active && train.routeId === route.id
        );

    });

    if (!availableRoute) return;

    const train = createTrain(availableRoute);

    trains.push(train);

    game.totalSpawned++;

    console.log(
        `${train.id} spawned on ${availableRoute.name}`
    );

}


/* =========================================
   9. CANVAS CONFIGURATION
========================================= */

function configureCanvas() {

    canvas.width = GAME_CONFIG.width;
    canvas.height = GAME_CONFIG.height;

    resizeCanvas();

}


function resizeCanvas() {

    const container = document.querySelector(".game-area");

    if (!container) return;

    const scale = Math.min(
        container.clientWidth / GAME_CONFIG.width,
        1
    );

    canvas.style.width =
        `${GAME_CONFIG.width * scale}px`;

    canvas.style.height =
        `${GAME_CONFIG.height * scale}px`;

}


/* =========================================
   10. GAME INITIALIZATION
========================================= */

function initializeGame() {

    console.log("G0084: Initializing Phase 4...");

    configureCanvas();

    initializeTrains();

    game.running = true;

    game.lastTime = 0;

    game.elapsedTime = 0;

    game.frameCount = 0;

    game.spawnTimer = 0;

    requestAnimationFrame(gameLoop);

    console.log("Train Movement System Ready!");

}


/* =========================================
   11. UPDATE FUNCTION
========================================= */

function update(deltaTime) {

    if (!game.running) return;

    game.elapsedTime += deltaTime;

    updateTrainMovement(deltaTime);

    updateTrainSpawning(deltaTime);

    updateTrainCount();

}


/* =========================================
   12. TRAIN MOVEMENT
========================================= */

function updateTrainMovement(deltaTime) {

    trains.forEach(train => {

        if (!train.active) return;

        const movement = train.speed * deltaTime;

        if (train.orientation === "horizontal") {

            train.x += movement * train.direction;

            // Keep the train on its assigned track.

            train.y = train.destinationY;

        }

        else if (train.orientation === "vertical") {

            train.y += movement * train.direction;

            train.x = train.destinationX;

        }

        checkDestination(train);

    });

}


/* =========================================
   13. DESTINATION DETECTION
========================================= */

function checkDestination(train) {

    let reachedDestination = false;

    if (train.orientation === "horizontal") {

        if (train.direction === 1) {

            reachedDestination =
                train.x >= train.destinationX;

        } else {

            reachedDestination =
                train.x <= train.destinationX;

        }

    }

    else if (train.orientation === "vertical") {

        if (train.direction === 1) {

            reachedDestination =
                train.y >= train.destinationY;

        } else {

            reachedDestination =
                train.y <= train.destinationY;

        }

    }

    if (reachedDestination) {

        deliverTrain(train);

    }

}


/* =========================================
   14. TRAIN DELIVERY
========================================= */

function deliverTrain(train) {

    if (!train.active) return;

    // Snap to destination.

    train.x = train.destinationX;

    train.y = train.destinationY;

    train.active = false;

    train.delivered = true;

    game.deliveredTrains++;

    console.log(
        `${train.id} successfully delivered!`
    );

}


/* =========================================
   15. REMOVE DELIVERED TRAINS
========================================= */

function removeDeliveredTrains() {

    for (let i = trains.length - 1; i >= 0; i--) {

        if (trains[i].delivered) {

            trains.splice(i, 1);

        }

    }

}


/* =========================================
   16. TRAIN SPAWNING TIMER
========================================= */

function updateTrainSpawning(deltaTime) {

    game.spawnTimer += deltaTime;

    if (game.spawnTimer >= GAME_CONFIG.spawnInterval) {

        game.spawnTimer = 0;

        spawnTrain();

    }

    // Remove completed trains.

    removeDeliveredTrains();

}


/* =========================================
   17. ACTIVE TRAIN COUNT
========================================= */

function updateTrainCount() {

    game.activeTrainCount = trains.filter(
        train => train.active
    ).length;

}


/* =========================================
   18. DRAW FUNCTION
========================================= */

function draw() {

    ctx.clearRect(
        0,
        0,
        GAME_CONFIG.width,
        GAME_CONFIG.height
    );

    drawBackground();

    drawGrassTexture();

    drawRailwayNetwork();

    drawRailwaySurroundings();

    drawStations();

    drawJunctions();

    drawAllTrains();

    drawGameHeader();

    drawMapLegend();

}


/* =========================================
   19. BACKGROUND
========================================= */

function drawBackground() {

    ctx.fillStyle = GAME_CONFIG.backgroundColor;

    ctx.fillRect(
        0,
        0,
        GAME_CONFIG.width,
        GAME_CONFIG.height
    );

    ctx.fillStyle = "rgba(255,255,255,0.025)";

    for (let y = 70; y < 650; y += 100) {

        ctx.fillRect(
            0,
            y,
            GAME_CONFIG.width,
            1
        );

    }

}


/* =========================================
   20. GRASS TEXTURE
========================================= */

function drawGrassTexture() {

    for (let i = 0; i < 350; i++) {

        const x = (i * 137) % GAME_CONFIG.width;

        const y = 70 + ((i * 83) % 560);

        ctx.fillStyle =
            i % 2 === 0
                ? "rgba(180,220,120,0.12)"
                : "rgba(20,60,25,0.12)";

        ctx.fillRect(x, y, 3, 3);

    }

}


/* =========================================
   21. RAILWAY NETWORK
========================================= */

function drawRailwayNetwork() {

    railway.horizontalTracks.forEach(y => {
        drawHorizontalTrack(y);
    });

    railway.verticalTracks.forEach(x => {
        drawVerticalTrack(x);
    });

}


function drawHorizontalTrack(y) {

    const startX = 25;
    const endX = 1175;

    ctx.fillStyle = "#686c70";

    ctx.fillRect(
        startX,
        y - 23,
        endX - startX,
        46
    );

    ctx.fillStyle = "#454a4f";

    ctx.fillRect(startX, y - 23, endX - startX, 4);

    ctx.fillRect(startX, y + 19, endX - startX, 4);

    for (let x = startX + 8; x < endX; x += 22) {

        if (isNearVerticalTrack(x)) continue;

        ctx.fillStyle = "#704a2c";

        ctx.fillRect(x, y - 21, 10, 42);

        ctx.fillStyle = "#9a7048";

        ctx.fillRect(x, y - 21, 3, 42);

    }

    drawHorizontalRails(startX, endX, y);

}


function drawVerticalTrack(x) {

    const startY = 75;
    const endY = 585;

    ctx.fillStyle = "#686c70";

    ctx.fillRect(
        x - 23,
        startY,
        46,
        endY - startY
    );

    ctx.fillStyle = "#454a4f";

    ctx.fillRect(x - 23, startY, 4, endY - startY);

    ctx.fillRect(x + 19, startY, 4, endY - startY);

    for (let y = startY + 8; y < endY; y += 22) {

        if (isNearHorizontalTrack(y)) continue;

        ctx.fillStyle = "#704a2c";

        ctx.fillRect(x - 21, y, 42, 10);

        ctx.fillStyle = "#9a7048";

        ctx.fillRect(x - 21, y, 42, 3);

    }

    drawVerticalRails(x, startY, endY);

}


/* =========================================
   22. RAILS
========================================= */

function drawHorizontalRails(startX, endX, y) {

    [-10, 10].forEach(offset => {

        ctx.fillStyle = "#c8d0d4";

        ctx.fillRect(
            startX,
            y + offset - 3,
            endX - startX,
            6
        );

        ctx.fillStyle = "#f0f2f3";

        ctx.fillRect(
            startX,
            y + offset - 2,
            endX - startX,
            2
        );

    });

}


function drawVerticalRails(x, startY, endY) {

    [-10, 10].forEach(offset => {

        ctx.fillStyle = "#c8d0d4";

        ctx.fillRect(
            x + offset - 3,
            startY,
            6,
            endY - startY
        );

        ctx.fillStyle = "#f0f2f3";

        ctx.fillRect(
            x + offset - 2,
            startY,
            2,
            endY - startY
        );

    });

}


function isNearVerticalTrack(x) {

    return railway.verticalTracks.some(
        trackX => Math.abs(x - trackX) < 32
    );

}


function isNearHorizontalTrack(y) {

    return railway.horizontalTracks.some(
        trackY => Math.abs(y - trackY) < 32
    );

}


/* =========================================
   23. SURROUNDINGS
========================================= */

function drawRailwaySurroundings() {

    railway.trees.forEach(tree => {
        drawTree(tree[0], tree[1]);
    });

    railway.bushes.forEach(bush => {
        drawBush(bush[0], bush[1]);
    });

}


function drawTree(x, y) {

    ctx.fillStyle = "rgba(0,0,0,0.2)";

    ctx.beginPath();

    ctx.ellipse(x + 4, y + 14, 19, 10, 0, 0, Math.PI * 2);

    ctx.fill();

    ctx.fillStyle = "#75502e";

    ctx.fillRect(x - 4, y + 2, 8, 17);

    ctx.fillStyle = "#244e2d";

    ctx.beginPath();

    ctx.arc(x, y - 2, 18, 0, Math.PI * 2);

    ctx.fill();

    ctx.fillStyle = "#397b3b";

    ctx.beginPath();

    ctx.arc(x - 5, y - 7, 12, 0, Math.PI * 2);

    ctx.fill();

    ctx.fillStyle = "#5d984a";

    ctx.beginPath();

    ctx.arc(x + 5, y - 5, 8, 0, Math.PI * 2);

    ctx.fill();

}


function drawBush(x, y) {

    ctx.fillStyle = "#285b31";

    ctx.beginPath();

    ctx.arc(x, y, 10, 0, Math.PI * 2);

    ctx.arc(x + 9, y - 3, 9, 0, Math.PI * 2);

    ctx.arc(x + 17, y, 8, 0, Math.PI * 2);

    ctx.fill();

}


/* =========================================
   24. STATIONS
========================================= */

function drawStations() {

    railway.stations.forEach(station => {

        drawStation(
            station.x,
            station.y,
            station.name
        );

    });

}


function drawStation(x, y, name) {

    ctx.fillStyle = "rgba(0,0,0,0.25)";

    ctx.fillRect(x - 7, y + 86, 150, 24);

    ctx.fillStyle = "#b5b8b5";

    ctx.fillRect(x - 10, y + 60, 150, 22);

    ctx.fillStyle = "#e4e0c8";

    ctx.fillRect(x - 10, y + 60, 150, 3);

    ctx.fillStyle = "#f4d35e";

    ctx.fillRect(x - 8, y + 77, 146, 3);

    ctx.fillStyle = "#d9d1b8";

    ctx.fillRect(x, y, 105, 55);

    ctx.fillStyle = "#9d4d35";

    ctx.fillRect(x - 5, y - 8, 115, 13);

    ctx.fillStyle = "#c46a47";

    ctx.fillRect(x, y - 7, 105, 4);

    ctx.fillStyle = "#60422d";

    ctx.fillRect(x + 43, y + 25, 20, 30);

    ctx.fillStyle = "#77b7c8";

    ctx.fillRect(x + 12, y + 15, 23, 17);

    ctx.fillRect(x + 70, y + 15, 23, 17);

    ctx.fillStyle = "#18384b";

    ctx.fillRect(x + 10, y - 25, 90, 16);

    ctx.fillStyle = "#ffffff";

    ctx.font = "bold 9px Arial";

    ctx.textAlign = "center";

    ctx.fillText(name, x + 55, y - 14);

    ctx.fillStyle = "#80542e";

    ctx.fillRect(x + 15, y + 88, 25, 5);

    ctx.fillRect(x + 17, y + 93, 3, 7);

    ctx.fillRect(x + 35, y + 93, 3, 7);

}


/* =========================================
   25. JUNCTIONS
========================================= */

function drawJunctions() {

    railway.verticalTracks.forEach(x => {

        railway.horizontalTracks.forEach(y => {

            drawJunction(x, y);

        });

    });

}


function drawJunction(x, y) {

    ctx.fillStyle = "#777b7e";

    ctx.fillRect(x - 19, y - 19, 38, 38);

    ctx.strokeStyle = "#d8dfe2";

    ctx.lineWidth = 3;

    ctx.beginPath();

    ctx.moveTo(x - 10, y - 10);

    ctx.lineTo(x + 10, y + 10);

    ctx.moveTo(x + 10, y - 10);

    ctx.lineTo(x - 10, y + 10);

    ctx.stroke();

    ctx.fillStyle = "#f5bd45";

    ctx.beginPath();

    ctx.arc(x, y, 4, 0, Math.PI * 2);

    ctx.fill();

}


/* =========================================
   26. TRAIN RENDERING
========================================= */

function drawAllTrains() {

    trains.forEach(train => {

        if (!train.active) return;

        drawTrain(train);

    });

}


function drawTrain(train) {

    ctx.save();

    ctx.translate(train.x, train.y);

    // Vertical train rotation.

    if (train.orientation === "vertical") {

        ctx.rotate(Math.PI / 2);

    }

    // Soft train shadow.

    ctx.shadowColor = "rgba(0,0,0,0.45)";

    ctx.shadowBlur = 10;

    ctx.shadowOffsetX = 3;

    ctx.shadowOffsetY = 4;

    drawTrainBody(train);

    ctx.shadowColor = "transparent";

    ctx.shadowBlur = 0;

    ctx.shadowOffsetX = 0;

    ctx.shadowOffsetY = 0;

    drawTrainWheels(train);

    drawTrainWindows(train);

    drawTrainFront(train);

    drawTrainLabel(train);

    ctx.restore();

}


/* =========================================
   27. TRAIN BODY
========================================= */

function drawTrainBody(train) {

    const gradient = ctx.createLinearGradient(
        0,
        -train.width / 2,
        0,
        train.width / 2
    );

    gradient.addColorStop(0, "#ffffff");

    gradient.addColorStop(0.15, train.primaryColor);

    gradient.addColorStop(0.85, train.primaryColor);

    gradient.addColorStop(1, train.secondaryColor);

    ctx.fillStyle = gradient;

    roundRect(
        -train.length / 2,
        -train.width / 2,
        train.length,
        train.width,
        8
    );

    ctx.fill();

    ctx.strokeStyle = train.secondaryColor;

    ctx.lineWidth = 2;

    ctx.stroke();

    ctx.fillStyle = "rgba(255,255,255,0.15)";

    roundRect(
        -train.length / 2 + 9,
        -train.width / 2 + 3,
        train.length - 18,
        train.width - 6,
        5
    );

    ctx.fill();

    if (train.type === "express") {

        ctx.fillStyle = "#f4f4f4";

        ctx.fillRect(-35, -2, 63, 4);

    }

    if (train.type === "passenger") {

        ctx.fillStyle = "#174e83";

        roundRect(-36, -12, 68, 24, 4);

        ctx.fill();

        ctx.strokeStyle = "#d8ecff";

        [-22, 0, 22].forEach(x => {

            ctx.beginPath();

            ctx.moveTo(x, -11);

            ctx.lineTo(x, 11);

            ctx.stroke();

        });

    }

    if (train.type === "cargo") {

        [-32, -10, 12].forEach(x => {

            ctx.fillStyle = "#bc791c";

            roundRect(x, -10, 19, 20, 3);

            ctx.fill();

            ctx.strokeStyle = "#f6c56a";

            ctx.stroke();

        });

    }

}


/* =========================================
   28. TRAIN WINDOWS
========================================= */

function drawTrainWindows(train) {

    const positions =
        train.type === "cargo"
            ? [28]
            : [-30, -10, 10, 28];

    positions.forEach(x => {

        drawWindow(
            x,
            -8,
            13,
            16,
            train.windowColor
        );

    });

}


function drawWindow(x, y, width, height, color) {

    ctx.fillStyle = "#173747";

    roundRect(x - 1, y - 1, width + 2, height + 2, 3);

    ctx.fill();

    ctx.fillStyle = color;

    roundRect(x, y, width, height, 2);

    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.45)";

    ctx.fillRect(x + 2, y + 2, 3, height - 4);

}


/* =========================================
   29. TRAIN WHEELS
========================================= */

function drawTrainWheels(train) {

    [-35, -5, 25].forEach(x => {

        drawWheel(x, -train.width / 2 - 1);

        drawWheel(x, train.width / 2 + 1);

    });

}


function drawWheel(x, y) {

    ctx.fillStyle = "#20272c";

    ctx.beginPath();

    ctx.arc(x, y, 5, 0, Math.PI * 2);

    ctx.fill();

    ctx.strokeStyle = "#a9b1b6";

    ctx.stroke();

    ctx.fillStyle = "#929ca2";

    ctx.beginPath();

    ctx.arc(x, y, 2, 0, Math.PI * 2);

    ctx.fill();

}


/* =========================================
   30. TRAIN HEADLIGHTS
========================================= */

function drawTrainFront(train) {

    const frontX = train.length / 2 - 5;

    const glow = ctx.createRadialGradient(
        frontX, 0, 1,
        frontX, 0, 18
    );

    glow.addColorStop(0, "rgba(255,255,180,0.6)");

    glow.addColorStop(1, "rgba(255,255,180,0)");

    ctx.fillStyle = glow;

    ctx.beginPath();

    ctx.arc(frontX, 0, 18, 0, Math.PI * 2);

    ctx.fill();

    [-9, 9].forEach(y => {

        ctx.fillStyle = "#f9e8a0";

        ctx.beginPath();

        ctx.arc(frontX, y, 3, 0, Math.PI * 2);

        ctx.fill();

        ctx.strokeStyle = "#ffffff";

        ctx.stroke();

    });

    ctx.fillStyle = "#343a40";

    ctx.fillRect(frontX - 4, -11, 5, 22);

}


/* =========================================
   31. TRAIN LABEL
========================================= */

function drawTrainLabel(train) {

    ctx.save();

    if (train.orientation === "vertical") {

        ctx.rotate(-Math.PI / 2);

    }

    ctx.fillStyle = "rgba(15,25,32,0.9)";

    roundRect(-25, -32, 50, 14, 4);

    ctx.fill();

    ctx.fillStyle = "#ffffff";

    ctx.font = "bold 9px Arial";

    ctx.textAlign = "center";

    ctx.textBaseline = "middle";

    ctx.fillText(train.id, 0, -25);

    ctx.restore();

}


/* =========================================
   32. REUSABLE ROUNDED RECTANGLE
========================================= */

function roundRect(x, y, width, height, radius) {

    ctx.beginPath();

    ctx.roundRect(
        x,
        y,
        width,
        height,
        radius
    );

}


/* =========================================
   33. GAME HEADER
========================================= */

function drawGameHeader() {

    ctx.fillStyle = "rgba(17,35,46,0.94)";

    ctx.fillRect(0, 0, 1200, 65);

    ctx.fillStyle = "#f5bd45";

    ctx.font = "bold 25px Arial";

    ctx.textAlign = "left";

    ctx.fillText(
        "G0084: TRAIN NETWORK",
        25,
        32
    );

    ctx.fillStyle = "#d0dce3";

    ctx.font = "12px Arial";

    ctx.fillText(
        "RAILWAY TRAFFIC MANAGEMENT SYSTEM",
        27,
        50
    );

    // Phase indicator.

    ctx.fillStyle = "#45a66b";

    ctx.fillRect(1040, 17, 135, 30);

    ctx.fillStyle = "#ffffff";

    ctx.font = "bold 13px Arial";

    ctx.textAlign = "center";

    ctx.fillText("PHASE 04", 1107, 37);

    // Active train count.

    ctx.fillStyle = "#ffffff";

    ctx.font = "bold 12px Arial";

    ctx.textAlign = "right";

    ctx.fillText(
        "ACTIVE TRAINS: " + game.activeTrainCount,
        1000,
        37
    );

}


/* =========================================
   34. MAP LEGEND AND STATISTICS
========================================= */

function drawMapLegend() {

    const x = 25;
    const y = 600;

    ctx.fillStyle = "rgba(17,35,46,0.94)";

    ctx.fillRect(x, y, 1150, 35);

    ctx.font = "bold 11px Arial";

    ctx.textAlign = "left";

    // Express.

    ctx.fillStyle = "#c93636";

    ctx.fillRect(42, y + 11, 17, 13);

    ctx.fillStyle = "#ffffff";

    ctx.fillText("EXPRESS", 65, y + 23);

    // Passenger.

    ctx.fillStyle = "#277ac4";

    ctx.fillRect(155, y + 11, 17, 13);

    ctx.fillStyle = "#ffffff";

    ctx.fillText("PASSENGER", 178, y + 23);

    // Cargo.

    ctx.fillStyle = "#e5a329";

    ctx.fillRect(285, y + 11, 17, 13);

    ctx.fillStyle = "#ffffff";

    ctx.fillText("CARGO", 308, y + 23);

    // Delivered count.

    ctx.fillStyle = "#8fe0a5";

    ctx.fillText(
        "DELIVERED: " + game.deliveredTrains,
        430,
        y + 23
    );

    // Total spawned.

    ctx.fillStyle = "#ffffff";

    ctx.textAlign = "right";

    ctx.fillText(
        "TOTAL SPAWNED: " + game.totalSpawned,
        1155,
        y + 23
    );

}


/* =========================================
   35. MAIN GAME LOOP
========================================= */

function gameLoop(timestamp) {

    if (!game.running) return;

    if (game.lastTime === 0) {

        game.lastTime = timestamp;

    }

    const deltaTime = Math.min(
        (timestamp - game.lastTime) / 1000,
        0.05
    );

    game.lastTime = timestamp;

    game.deltaTime = deltaTime;

    game.frameCount++;

    update(deltaTime);

    draw();

    requestAnimationFrame(gameLoop);

}


/* =========================================
   36. WINDOW RESIZE
========================================= */

window.addEventListener("resize", resizeCanvas);


/* =========================================
   37. START GAME
========================================= */

window.addEventListener("DOMContentLoaded", () => {

    try {

        game.activeTrainCount = 0;

        initializeGame();

    } catch (error) {

        console.error(
            "Game Initialization Error:",
            error
        );

    }

});
