
"use strict";

/* =========================================
   G0084: TRAIN NETWORK
   PHASE 2 - GAME SCREEN DESIGN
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
   5. CANVAS CONFIGURATION
========================================= */

function configureCanvas() {

    canvas.width = GAME_CONFIG.width;
    canvas.height = GAME_CONFIG.height;

    resizeCanvas();

}


/* =========================================
   6. RESPONSIVE SCALING
========================================= */

function resizeCanvas() {

    const container = document.querySelector(".game-area");

    if (!container) return;

    const scale = Math.min(
        container.clientWidth / GAME_CONFIG.width,
        1
    );

    canvas.style.width = `${GAME_CONFIG.width * scale}px`;

    canvas.style.height = `${GAME_CONFIG.height * scale}px`;

}


/* =========================================
   7. GAME INITIALIZATION
========================================= */

function initializeGame() {

    console.log("G0084: Train Network Initializing...");

    configureCanvas();

    game.running = true;
    game.lastTime = 0;
    game.elapsedTime = 0;
    game.frameCount = 0;

    requestAnimationFrame(gameLoop);

    console.log("Railway Environment Loaded Successfully!");

}


/* =========================================
   8. UPDATE FUNCTION
========================================= */

function update(deltaTime) {

    if (!game.running) return;

    game.elapsedTime += deltaTime;

    /*
       Future Phase Features:

       - Train movement
       - Train spawning
       - Signal management
       - Railway switching
       - Collision detection
       - Traffic management
    */

}


/* =========================================
   9. DRAW FUNCTION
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

    drawGameHeader();

    drawMapLegend();

}


/* =========================================
   10. BACKGROUND
========================================= */

function drawBackground() {

    ctx.fillStyle = GAME_CONFIG.backgroundColor;

    ctx.fillRect(
        0,
        0,
        GAME_CONFIG.width,
        GAME_CONFIG.height
    );

    // Subtle ground variation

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
   11. GRASS TEXTURE
========================================= */

function drawGrassTexture() {

    for (let i = 0; i < 350; i++) {

        const x = (i * 137) % GAME_CONFIG.width;

        const y = 70 + ((i * 83) % 560);

        ctx.fillStyle =
            i % 2 === 0
                ? "rgba(180,220,120,0.12)"
                : "rgba(20,60,25,0.12)";

        ctx.fillRect(
            x,
            y,
            3,
            3
        );

    }

}


/* =========================================
   12. RAILWAY NETWORK
========================================= */

function drawRailwayNetwork() {

    // Draw horizontal tracks

    railway.horizontalTracks.forEach(y => {

        drawHorizontalTrack(y);

    });

    // Draw vertical tracks

    railway.verticalTracks.forEach(x => {

        drawVerticalTrack(x);

    });

}


/* =========================================
   13. HORIZONTAL TRACK
========================================= */

function drawHorizontalTrack(y) {

    const startX = 25;
    const endX = 1175;

    // Track ballast

    ctx.fillStyle = "#686c70";

    ctx.fillRect(
        startX,
        y - 23,
        endX - startX,
        46
    );

    // Ballast edge

    ctx.fillStyle = "#454a4f";

    ctx.fillRect(startX, y - 23, endX - startX, 4);

    ctx.fillRect(startX, y + 19, endX - startX, 4);

    // Wooden sleepers

    for (let x = startX + 8; x < endX; x += 22) {

        // Keep junction crossings clear

        if (isNearVerticalTrack(x)) continue;

        ctx.fillStyle = "#704a2c";

        ctx.fillRect(
            x,
            y - 21,
            10,
            42
        );

        ctx.fillStyle = "#9a7048";

        ctx.fillRect(
            x,
            y - 21,
            3,
            42
        );

    }

    // Steel rails

    drawHorizontalRails(startX, endX, y);

}


/* =========================================
   14. VERTICAL TRACK
========================================= */

function drawVerticalTrack(x) {

    const startY = 75;
    const endY = 585;

    // Track ballast

    ctx.fillStyle = "#686c70";

    ctx.fillRect(
        x - 23,
        startY,
        46,
        endY - startY
    );

    // Ballast edges

    ctx.fillStyle = "#454a4f";

    ctx.fillRect(x - 23, startY, 4, endY - startY);

    ctx.fillRect(x + 19, startY, 4, endY - startY);

    // Wooden sleepers

    for (let y = startY + 8; y < endY; y += 22) {

        if (isNearHorizontalTrack(y)) continue;

        ctx.fillStyle = "#704a2c";

        ctx.fillRect(
            x - 21,
            y,
            42,
            10
        );

        ctx.fillStyle = "#9a7048";

        ctx.fillRect(
            x - 21,
            y,
            42,
            3
        );

    }

    // Steel rails

    drawVerticalRails(x, startY, endY);

}


/* =========================================
   15. TRACK RAILS
========================================= */

function drawHorizontalRails(startX, endX, y) {

    const railOffsets = [-10, 10];

    railOffsets.forEach(offset => {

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

    const railOffsets = [-10, 10];

    railOffsets.forEach(offset => {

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
   16. JUNCTION DISTANCE CHECKS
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
   17. RAILWAY SURROUNDINGS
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
   18. TREE DRAWING
========================================= */

function drawTree(x, y) {

    // Tree shadow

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

    // Tree trunk

    ctx.fillStyle = "#75502e";

    ctx.fillRect(
        x - 4,
        y + 2,
        8,
        17
    );

    // Tree leaves

    ctx.fillStyle = "#244e2d";

    ctx.beginPath();

    ctx.arc(
        x,
        y - 2,
        18,
        0,
        Math.PI * 2
    );

    ctx.fill();

    ctx.fillStyle = "#397b3b";

    ctx.beginPath();

    ctx.arc(
        x - 5,
        y - 7,
        12,
        0,
        Math.PI * 2
    );

    ctx.fill();

    ctx.fillStyle = "#5d984a";

    ctx.beginPath();

    ctx.arc(
        x + 5,
        y - 5,
        8,
        0,
        Math.PI * 2
    );

    ctx.fill();

}


/* =========================================
   19. BUSH DRAWING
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
   20. RAILWAY STATIONS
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


/* =========================================
   21. SINGLE STATION
========================================= */

function drawStation(x, y, name) {

    // Platform shadow

    ctx.fillStyle = "rgba(0,0,0,0.25)";

    ctx.fillRect(
        x - 7,
        y + 86,
        150,
        24
    );

    // Platform

    ctx.fillStyle = "#b5b8b5";

    ctx.fillRect(
        x - 10,
        y + 60,
        150,
        22
    );

    // Platform border

    ctx.fillStyle = "#e4e0c8";

    ctx.fillRect(
        x - 10,
        y + 60,
        150,
        3
    );

    // Yellow safety line

    ctx.fillStyle = "#f4d35e";

    ctx.fillRect(
        x - 8,
        y + 77,
        146,
        3
    );

    // Station building

    ctx.fillStyle = "#d9d1b8";

    ctx.fillRect(
        x,
        y,
        105,
        55
    );

    // Building roof

    ctx.fillStyle = "#9d4d35";

    ctx.fillRect(
        x - 5,
        y - 8,
        115,
        13
    );

    // Roof highlight

    ctx.fillStyle = "#c46a47";

    ctx.fillRect(
        x,
        y - 7,
        105,
        4
    );

    // Station door

    ctx.fillStyle = "#60422d";

    ctx.fillRect(
        x + 43,
        y + 25,
        20,
        30
    );

    // Windows

    ctx.fillStyle = "#77b7c8";

    ctx.fillRect(
        x + 12,
        y + 15,
        23,
        17
    );

    ctx.fillRect(
        x + 70,
        y + 15,
        23,
        17
    );

    // Station name board

    ctx.fillStyle = "#18384b";

    ctx.fillRect(
        x + 10,
        y - 25,
        90,
        16
    );

    ctx.fillStyle = "#ffffff";

    ctx.font = "bold 9px Arial";

    ctx.textAlign = "center";

    ctx.fillText(
        name,
        x + 55,
        y - 14
    );

    // Platform bench

    ctx.fillStyle = "#80542e";

    ctx.fillRect(
        x + 15,
        y + 88,
        25,
        5
    );

    ctx.fillRect(
        x + 17,
        y + 93,
        3,
        7
    );

    ctx.fillRect(
        x + 35,
        y + 93,
        3,
        7
    );

}


/* =========================================
   22. RAILWAY JUNCTIONS
========================================= */

function drawJunctions() {

    railway.verticalTracks.forEach(x => {

        railway.horizontalTracks.forEach(y => {

            drawJunction(x, y);

        });

    });

}


/* =========================================
   23. SINGLE JUNCTION
========================================= */

function drawJunction(x, y) {

    // Junction center

    ctx.fillStyle = "#777b7e";

    ctx.fillRect(
        x - 19,
        y - 19,
        38,
        38
    );

    // Center crossing details

    ctx.strokeStyle = "#d8dfe2";

    ctx.lineWidth = 3;

    ctx.beginPath();

    ctx.moveTo(x - 10, y - 10);

    ctx.lineTo(x + 10, y + 10);

    ctx.moveTo(x + 10, y - 10);

    ctx.lineTo(x - 10, y + 10);

    ctx.stroke();

    // Junction center marker

    ctx.fillStyle = "#f5bd45";

    ctx.beginPath();

    ctx.arc(
        x,
        y,
        4,
        0,
        Math.PI * 2
    );

    ctx.fill();

}


/* =========================================
   24. GAME HEADER ON CANVAS
========================================= */

function drawGameHeader() {

    // Header background

    ctx.fillStyle = "rgba(17, 35, 46, 0.94)";

    ctx.fillRect(
        0,
        0,
        GAME_CONFIG.width,
        65
    );

    // Game title

    ctx.fillStyle = "#f5bd45";

    ctx.font = "bold 25px Arial";

    ctx.textAlign = "left";

    ctx.fillText(
        "G0084: TRAIN NETWORK",
        25,
        32
    );

    // Subtitle

    ctx.fillStyle = "#d0dce3";

    ctx.font = "12px Arial";

    ctx.fillText(
        "RAILWAY TRAFFIC MANAGEMENT SYSTEM",
        27,
        50
    );

    // Phase indicator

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
        "PHASE 02",
        1107,
        37
    );

}


/* =========================================
   25. MAP LEGEND
========================================= */

function drawMapLegend() {

    const x = 25;
    const y = 600;

    // Legend background

    ctx.fillStyle = "rgba(17, 35, 46, 0.92)";

    ctx.fillRect(
        x,
        y,
        1150,
        35
    );

    ctx.font = "bold 11px Arial";

    ctx.textAlign = "left";

    // Track legend

    ctx.fillStyle = "#d0dce3";

    ctx.fillRect(
        42,
        y + 13,
        24,
        5
    );

    ctx.fillStyle = "#ffffff";

    ctx.fillText(
        "RAILWAY TRACK",
        73,
        y + 23
    );

    // Station legend

    ctx.fillStyle = "#d9d1b8";

    ctx.fillRect(
        235,
        y + 10,
        17,
        14
    );

    ctx.fillStyle = "#ffffff";

    ctx.fillText(
        "STATION",
        260,
        y + 23
    );

    // Junction legend

    ctx.fillStyle = "#f5bd45";

    ctx.beginPath();

    ctx.arc(
        410,
        y + 18,
        6,
        0,
        Math.PI * 2
    );

    ctx.fill();

    ctx.fillStyle = "#ffffff";

    ctx.fillText(
        "JUNCTION",
        425,
        y + 23
    );

    // Grass legend

    ctx.fillStyle = "#5d984a";

    ctx.fillRect(
        570,
        y + 10,
        17,
        14
    );

    ctx.fillStyle = "#ffffff";

    ctx.fillText(
        "GRASS",
        595,
        y + 23
    );

    // Network information

    ctx.fillStyle = "#b8c9d3";

    ctx.textAlign = "right";

    ctx.fillText(
        "3 STATIONS  |  2 HORIZONTAL TRACKS  |  3 VERTICAL TRACKS",
        1155,
        y + 23
    );

}


/* =========================================
   26. MAIN GAME LOOP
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
   27. WINDOW RESIZE
========================================= */

window.addEventListener("resize", resizeCanvas);


/* =========================================
   28. START GAME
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
