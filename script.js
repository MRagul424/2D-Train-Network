
"use strict";

/* =========================================
   G0084: TRAIN NETWORK
   PHASE 3 - TRAIN SPRITE CREATION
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
    backgroundColor: "#527c43"
};


/* =========================================
   3. GAME STATE
========================================= */

const game = {
    running: false,
    lastTime: 0,
    deltaTime: 0,
    elapsedTime: 0,
    frameCount: 0
};


/* =========================================
   4. RAILWAY NETWORK DATA
========================================= */

const railway = {

    horizontalTracks: [220, 450],

    verticalTracks: [300, 600, 900],

    stations: [
        {
            name: "NORTH STATION",
            x: 105,
            y: 145
        },
        {
            name: "CENTRAL STATION",
            x: 475,
            y: 480
        },
        {
            name: "SOUTH STATION",
            x: 1000,
            y: 145
        }
    ],

    trees: [
        [60, 100],
        [220, 100],
        [420, 100],
        [760, 100],
        [1100, 100],
        [100, 350],
        [450, 350],
        [760, 350],
        [1100, 350],
        [60, 550],
        [220, 560],
        [430, 560],
        [780, 560],
        [1080, 560]
    ],

    bushes: [
        [160, 310],
        [500, 100],
        [700, 310],
        [1050, 310],
        [400, 550],
        [1100, 540]
    ]

};


/* =========================================
   5. TRAIN CONFIGURATION
========================================= */

// Every train has independent properties.

const trains = [

    {
        id: "T01",
        name: "EXPRESS",
        type: "express",

        x: 185,
        y: 220,

        orientation: "horizontal",

        length: 108,
        width: 34,

        primaryColor: "#c93636",
        secondaryColor: "#8e2020",
        windowColor: "#a8e5f5",

        speed: 0,
        active: true
    },

    {
        id: "T02",
        name: "PASSENGER",
        type: "passenger",

        x: 750,
        y: 450,

        orientation: "horizontal",

        length: 108,
        width: 34,

        primaryColor: "#277ac4",
        secondaryColor: "#164e83",
        windowColor: "#b5e9fa",

        speed: 0,
        active: true
    },

    {
        id: "T03",
        name: "CARGO",
        type: "cargo",

        x: 600,
        y: 335,

        orientation: "vertical",

        length: 108,
        width: 34,

        primaryColor: "#e5a329",
        secondaryColor: "#a56b13",
        windowColor: "#b8e5ee",

        speed: 0,
        active: true
    }

];


/* =========================================
   6. CANVAS CONFIGURATION
========================================= */

function configureCanvas() {

    canvas.width = GAME_CONFIG.width;
    canvas.height = GAME_CONFIG.height;

    resizeCanvas();

}


/* =========================================
   7. RESPONSIVE SCALING
========================================= */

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
   8. GAME INITIALIZATION
========================================= */

function initializeGame() {

    console.log("G0084: Train Network Initializing...");

    configureCanvas();

    game.running = true;
    game.lastTime = 0;
    game.elapsedTime = 0;
    game.frameCount = 0;

    requestAnimationFrame(gameLoop);

    console.log("Railway Environment Loaded!");
    console.log("Train Sprites Loaded:", trains.length);

}


/* =========================================
   9. UPDATE FUNCTION
========================================= */

function update(deltaTime) {

    if (!game.running) return;

    game.elapsedTime += deltaTime;

    /*
       Future Phase Features:

       - Train movement
       - Speed control
       - Railway signals
       - Train collision detection
       - Route switching
       - Traffic management
    */

}


/* =========================================
   10. DRAW FUNCTION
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

    // Draw all trains

    drawAllTrains();

    drawGameHeader();

    drawMapLegend();

}


/* =========================================
   11. BACKGROUND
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
   12. GRASS TEXTURE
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
   13. RAILWAY NETWORK
========================================= */

function drawRailwayNetwork() {

    railway.horizontalTracks.forEach(y => {
        drawHorizontalTrack(y);
    });

    railway.verticalTracks.forEach(x => {
        drawVerticalTrack(x);
    });

}


/* =========================================
   14. HORIZONTAL TRACK
========================================= */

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


/* =========================================
   15. VERTICAL TRACK
========================================= */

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
   16. TRACK RAILS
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


/* =========================================
   17. TRACK CHECKING
========================================= */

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
   18. RAILWAY SURROUNDINGS
========================================= */

function drawRailwaySurroundings() {

    railway.trees.forEach(tree => {
        drawTree(tree[0], tree[1]);
    });

    railway.bushes.forEach(bush => {
        drawBush(bush[0], bush[1]);
    });

}


/* =========================================
   19. TREE DRAWING
========================================= */

function drawTree(x, y) {

    ctx.fillStyle = "rgba(0,0,0,0.2)";

    ctx.beginPath();

    ctx.ellipse(
        x + 4,
        y + 14,
        19,
        10,
        0,
        0,
        Math.PI * 2
    );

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


/* =========================================
   20. BUSH DRAWING
========================================= */

function drawBush(x, y) {

    ctx.fillStyle = "#285b31";

    ctx.beginPath();

    ctx.arc(x, y, 10, 0, Math.PI * 2);

    ctx.arc(x + 9, y - 3, 9, 0, Math.PI * 2);

    ctx.arc(x + 17, y, 8, 0, Math.PI * 2);

    ctx.fill();

}


/* =========================================
   21. STATIONS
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

    // Platform

    ctx.fillStyle = "#b5b8b5";

    ctx.fillRect(x - 10, y + 60, 150, 22);

    ctx.fillStyle = "#e4e0c8";

    ctx.fillRect(x - 10, y + 60, 150, 3);

    ctx.fillStyle = "#f4d35e";

    ctx.fillRect(x - 8, y + 77, 146, 3);

    // Station building

    ctx.fillStyle = "#d9d1b8";

    ctx.fillRect(x, y, 105, 55);

    // Roof

    ctx.fillStyle = "#9d4d35";

    ctx.fillRect(x - 5, y - 8, 115, 13);

    ctx.fillStyle = "#c46a47";

    ctx.fillRect(x, y - 7, 105, 4);

    // Door

    ctx.fillStyle = "#60422d";

    ctx.fillRect(x + 43, y + 25, 20, 30);

    // Windows

    ctx.fillStyle = "#77b7c8";

    ctx.fillRect(x + 12, y + 15, 23, 17);

    ctx.fillRect(x + 70, y + 15, 23, 17);

    // Station board

    ctx.fillStyle = "#18384b";

    ctx.fillRect(x + 10, y - 25, 90, 16);

    ctx.fillStyle = "#ffffff";

    ctx.font = "bold 9px Arial";

    ctx.textAlign = "center";

    ctx.fillText(name, x + 55, y - 14);

    // Bench

    ctx.fillStyle = "#80542e";

    ctx.fillRect(x + 15, y + 88, 25, 5);

    ctx.fillRect(x + 17, y + 93, 3, 7);

    ctx.fillRect(x + 35, y + 93, 3, 7);

}


/* =========================================
   22. JUNCTIONS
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
   23. TRAIN RENDERING SYSTEM
========================================= */

// Draw all active trains.

function drawAllTrains() {

    trains.forEach(train => {

        if (!train.active) return;

        drawTrain(train);

    });

}


/* =========================================
   24. MAIN TRAIN FUNCTION
========================================= */

function drawTrain(train) {

    ctx.save();

    // Move origin to train position.

    ctx.translate(train.x, train.y);

    // Support horizontal and vertical trains.

    if (train.orientation === "vertical") {

        ctx.rotate(Math.PI / 2);

    }

    // Soft shadow.

    ctx.shadowColor = "rgba(0,0,0,0.45)";

    ctx.shadowBlur = 10;

    ctx.shadowOffsetX = 3;

    ctx.shadowOffsetY = 4;

    // Draw train body.

    drawTrainBody(train);

    // Remove shadow for details.

    ctx.shadowColor = "transparent";

    ctx.shadowBlur = 0;

    ctx.shadowOffsetX = 0;

    ctx.shadowOffsetY = 0;

    // Draw wheels.

    drawTrainWheels(train);

    // Draw windows.

    drawTrainWindows(train);

    // Draw front section.

    drawTrainFront(train);

    // Draw train identification.

    drawTrainLabel(train);

    ctx.restore();

}


/* =========================================
   25. TRAIN BODY
========================================= */

function drawTrainBody(train) {

    const length = train.length;
    const width = train.width;

    // Main body gradient.

    const gradient = ctx.createLinearGradient(
        0,
        -width / 2,
        0,
        width / 2
    );

    gradient.addColorStop(0, "#ffffff");

    gradient.addColorStop(0.15, train.primaryColor);

    gradient.addColorStop(0.85, train.primaryColor);

    gradient.addColorStop(1, train.secondaryColor);

    ctx.fillStyle = gradient;

    roundRect(
        -length / 2,
        -width / 2,
        length,
        width,
        8
    );

    ctx.fill();

    // Body outline.

    ctx.strokeStyle = train.secondaryColor;

    ctx.lineWidth = 2;

    ctx.stroke();

    // Roof center strip.

    ctx.fillStyle = "rgba(255,255,255,0.15)";

    roundRect(
        -length / 2 + 9,
        -width / 2 + 3,
        length - 18,
        width - 6,
        5
    );

    ctx.fill();

    // Type-specific body details.

    if (train.type === "express") {

        drawExpressDetails(train);

    } else if (train.type === "passenger") {

        drawPassengerDetails(train);

    } else if (train.type === "cargo") {

        drawCargoDetails(train);

    }

}


/* =========================================
   26. EXPRESS TRAIN DETAILS
========================================= */

function drawExpressDetails(train) {

    // White aerodynamic stripe.

    ctx.fillStyle = "#f4f4f4";

    ctx.fillRect(
        -35,
        -2,
        63,
        4
    );

    // Front nose highlight.

    ctx.fillStyle = "#ff7777";

    ctx.fillRect(
        35,
        -7,
        10,
        14
    );

    // Decorative side panels.

    ctx.fillStyle = "#922626";

    ctx.fillRect(
        -36,
        -12,
        12,
        4
    );

    ctx.fillRect(
        -36,
        8,
        12,
        4
    );

}


/* =========================================
   27. PASSENGER TRAIN DETAILS
========================================= */

function drawPassengerDetails(train) {

    // Blue roof section.

    ctx.fillStyle = "#174e83";

    roundRect(
        -36,
        -12,
        68,
        24,
        4
    );

    ctx.fill();

    // Passenger carriage divisions.

    ctx.strokeStyle = "#d8ecff";

    ctx.lineWidth = 1;

    [-22, 0, 22].forEach(x => {

        ctx.beginPath();

        ctx.moveTo(x, -11);

        ctx.lineTo(x, 11);

        ctx.stroke();

    });

    // Decorative white stripe.

    ctx.fillStyle = "#ffffff";

    ctx.fillRect(
        -35,
        10,
        70,
        2
    );

}


/* =========================================
   28. CARGO TRAIN DETAILS
========================================= */

function drawCargoDetails(train) {

    // Cargo compartment sections.

    const positions = [-32, -10, 12];

    positions.forEach(x => {

        ctx.fillStyle = "#bc791c";

        roundRect(
            x,
            -10,
            19,
            20,
            3
        );

        ctx.fill();

        ctx.strokeStyle = "#f6c56a";

        ctx.lineWidth = 1;

        ctx.stroke();

        // Cargo top markings.

        ctx.fillStyle = "#f6d48c";

        ctx.fillRect(
            x + 5,
            -5,
            9,
            2
        );

        ctx.fillRect(
            x + 5,
            3,
            9,
            2
        );

    });

    // Yellow roof strip.

    ctx.fillStyle = "#fff0a5";

    ctx.fillRect(
        34,
        -11,
        10,
        22
    );

}


/* =========================================
   29. TRAIN WINDOWS
========================================= */

function drawTrainWindows(train) {

    if (train.type === "cargo") {

        drawWindow(28, -7, 12, 14, train.windowColor);

        return;

    }

    // Main front cabin window.

    drawWindow(
        28,
        -9,
        12,
        18,
        train.windowColor
    );

    // Additional windows.

    const windowPositions = [-30, -10, 10];

    windowPositions.forEach(x => {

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

    roundRect(
        x - 1,
        y - 1,
        width + 2,
        height + 2,
        3
    );

    ctx.fill();

    ctx.fillStyle = color;

    roundRect(
        x,
        y,
        width,
        height,
        2
    );

    ctx.fill();

    // Glass reflection.

    ctx.fillStyle = "rgba(255,255,255,0.45)";

    ctx.fillRect(
        x + 2,
        y + 2,
        3,
        height - 4
    );

}


/* =========================================
   30. TRAIN WHEELS
========================================= */

function drawTrainWheels(train) {

    const wheelPositions = [
        -35,
        -5,
        25
    ];

    wheelPositions.forEach(x => {

        // Left wheel.

        drawWheel(
            x,
            -train.width / 2 - 1
        );

        // Right wheel.

        drawWheel(
            x,
            train.width / 2 + 1
        );

    });

}


function drawWheel(x, y) {

    ctx.fillStyle = "#20272c";

    ctx.beginPath();

    ctx.arc(
        x,
        y,
        5,
        0,
        Math.PI * 2
    );

    ctx.fill();

    ctx.strokeStyle = "#a9b1b6";

    ctx.lineWidth = 1;

    ctx.stroke();

    // Wheel center.

    ctx.fillStyle = "#929ca2";

    ctx.beginPath();

    ctx.arc(
        x,
        y,
        2,
        0,
        Math.PI * 2
    );

    ctx.fill();

}


/* =========================================
   31. TRAIN HEADLIGHTS
========================================= */

function drawTrainFront(train) {

    // Front is on the positive X side.

    const frontX = train.length / 2 - 5;

    // Headlight glow.

    const glow = ctx.createRadialGradient(
        frontX,
        0,
        1,
        frontX,
        0,
        18
    );

    glow.addColorStop(0, "rgba(255,255,180,0.6)");

    glow.addColorStop(1, "rgba(255,255,180,0)");

    ctx.fillStyle = glow;

    ctx.beginPath();

    ctx.arc(
        frontX,
        0,
        18,
        0,
        Math.PI * 2
    );

    ctx.fill();

    // Two headlights.

    [-9, 9].forEach(y => {

        ctx.fillStyle = "#f9e8a0";

        ctx.beginPath();

        ctx.arc(
            frontX,
            y,
            3,
            0,
            Math.PI * 2
        );

        ctx.fill();

        ctx.strokeStyle = "#ffffff";

        ctx.lineWidth = 1;

        ctx.stroke();

    });

    // Front bumper.

    ctx.fillStyle = "#343a40";

    ctx.fillRect(
        frontX - 4,
        -11,
        5,
        22
    );

}


/* =========================================
   32. TRAIN IDENTIFICATION LABEL
========================================= */

function drawTrainLabel(train) {

    ctx.save();

    // Counter-rotate label for vertical trains.

    if (train.orientation === "vertical") {

        ctx.rotate(-Math.PI / 2);

    }

    const labelColor = train.primaryColor;

    ctx.fillStyle = "rgba(15,25,32,0.9)";

    roundRect(
        -25,
        -32,
        50,
        14,
        4
    );

    ctx.fill();

    ctx.fillStyle = "#ffffff";

    ctx.font = "bold 9px Arial";

    ctx.textAlign = "center";

    ctx.textBaseline = "middle";

    ctx.fillText(
        train.id,
        0,
        -25
    );

    ctx.restore();

}


/* =========================================
   33. REUSABLE ROUNDED RECTANGLE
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
   34. DRAW GAME HEADER
========================================= */

function drawGameHeader() {

    ctx.fillStyle = "rgba(17,35,46,0.94)";

    ctx.fillRect(
        0,
        0,
        GAME_CONFIG.width,
        65
    );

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

    ctx.fillStyle = "#45a66b";

    ctx.fillRect(
        1040,
        17,
        135,
        30
    );

    ctx.fillStyle = "#ffffff";

    ctx.font = "bold 13px Arial";

    ctx.textAlign = "center";

    ctx.fillText(
        "PHASE 03",
        1107,
        37
    );

}


/* =========================================
   35. MAP LEGEND
========================================= */

function drawMapLegend() {

    const x = 25;
    const y = 600;

    ctx.fillStyle = "rgba(17,35,46,0.94)";

    ctx.fillRect(
        x,
        y,
        1150,
        35
    );

    // Railway

    ctx.fillStyle = "#d0dce3";

    ctx.fillRect(42, y + 13, 24, 5);

    ctx.fillStyle = "#ffffff";

    ctx.font = "bold 11px Arial";

    ctx.textAlign = "left";

    ctx.fillText(
        "RAILWAY",
        73,
        y + 23
    );

    // Station

    ctx.fillStyle = "#d9d1b8";

    ctx.fillRect(180, y + 10, 17, 14);

    ctx.fillStyle = "#ffffff";

    ctx.fillText(
        "STATION",
        205,
        y + 23
    );

    // Express train

    drawLegendTrain(320, y + 17, "#c93636");

    ctx.fillStyle = "#ffffff";

    ctx.fillText(
        "EXPRESS",
        343,
        y + 23
    );

    // Passenger train

    drawLegendTrain(455, y + 17, "#277ac4");

    ctx.fillStyle = "#ffffff";

    ctx.fillText(
        "PASSENGER",
        478,
        y + 23
    );

    // Cargo train

    drawLegendTrain(620, y + 17, "#e5a329");

    ctx.fillStyle = "#ffffff";

    ctx.fillText(
        "CARGO",
        643,
        y + 23
    );

    // Train count

    ctx.fillStyle = "#b8c9d3";

    ctx.textAlign = "right";

    ctx.fillText(
        "TOTAL TRAINS: " + trains.filter(t => t.active).length,
        1155,
        y + 23
    );

}


function drawLegendTrain(x, y, color) {

    ctx.fillStyle = color;

    roundRect(
        x - 8,
        y - 6,
        16,
        12,
        3
    );

    ctx.fill();

    ctx.fillStyle = "#20272c";

    ctx.fillRect(
        x - 5,
        y - 7,
        3,
        2
    );

    ctx.fillRect(
        x + 2,
        y + 5,
        3,
        2
    );

}


/* =========================================
   36. MAIN GAME LOOP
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
   37. WINDOW RESIZE
========================================= */

window.addEventListener("resize", resizeCanvas);


/* =========================================
   38. START GAME
========================================= */

window.addEventListener("DOMContentLoaded", () => {

    try {

        initializeGame();

    } catch (error) {

        console.error(
            "Game Initialization Error:",
            error
        );

    }

});
