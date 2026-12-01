
"use strict";

/* =====================================
   G0084: TRAIN NETWORK
   PHASE 1 - PROJECT INITIALIZATION
===================================== */


/* 1. CANVAS INITIALIZATION */

const canvas = document.getElementById("gameCanvas");

if (!canvas) {
    throw new Error("Game Canvas not found!");
}

const ctx = canvas.getContext("2d");

if (!ctx) {
    throw new Error("Canvas 2D context is not supported!");
}


/* 2. GAME CONFIGURATION */

const GAME_CONFIG = {

    width: 1200,
    height: 650,

    backgroundColor: "#263746",

    targetFPS: 60

};


/* 3. GAME STATE */

const game = {

    running: false,

    lastTime: 0,

    deltaTime: 0,

    elapsedTime: 0,

    frameCount: 0

};


/* 4. CANVAS SIZE */

function configureCanvas() {

    canvas.width = GAME_CONFIG.width;
    canvas.height = GAME_CONFIG.height;

    resizeCanvas();

}


/* 5. RESPONSIVE SCALING */

function resizeCanvas() {

    const container = document.querySelector(".game-area");

    if (!container) return;

    const availableWidth = container.clientWidth;

    const scale = Math.min(
        availableWidth / GAME_CONFIG.width,
        1
    );

    canvas.style.width =
        `${GAME_CONFIG.width * scale}px`;

    canvas.style.height =
        `${GAME_CONFIG.height * scale}px`;

}


/* 6. GAME INITIALIZATION */

function initializeGame() {

    console.log("G0084: Train Network Initializing...");

    configureCanvas();

    game.running = true;

    game.lastTime = 0;

    game.elapsedTime = 0;

    game.frameCount = 0;

    requestAnimationFrame(gameLoop);

    console.log("Game Initialized Successfully!");

}


/* 7. UPDATE FUNCTION */

function update(deltaTime) {

    if (!game.running) return;

    // Future phases:
    // Train movement
    // Track management
    // Collision detection
    // Traffic control
    // Signal management

    game.elapsedTime += deltaTime;

}


/* 8. DRAW FUNCTION */

function draw() {

    // Clear previous frame

    ctx.clearRect(
        0,
        0,
        GAME_CONFIG.width,
        GAME_CONFIG.height
    );

    // Background

    ctx.fillStyle = GAME_CONFIG.backgroundColor;

    ctx.fillRect(
        0,
        0,
        GAME_CONFIG.width,
        GAME_CONFIG.height
    );

    // Initial game title

    ctx.fillStyle = "#ffffff";

    ctx.textAlign = "center";

    ctx.font = "bold 32px Arial";

    ctx.fillText(
        "G0084: TRAIN NETWORK",
        GAME_CONFIG.width / 2,
        GAME_CONFIG.height / 2 - 20
    );

    // Initialization message

    ctx.fillStyle = "#f5b942";

    ctx.font = "18px Arial";

    ctx.fillText(
        "Game Environment Ready!",
        GAME_CONFIG.width / 2,
        GAME_CONFIG.height / 2 + 25
    );

}


/* 9. MAIN GAME LOOP */

function gameLoop(timestamp) {

    if (!game.running) return;

    if (game.lastTime === 0) {
        game.lastTime = timestamp;
    }

    // Calculate delta time in seconds

    const deltaTime = Math.min(
        (timestamp - game.lastTime) / 1000,
        0.05
    );

    game.lastTime = timestamp;

    game.deltaTime = deltaTime;

    game.frameCount++;

    // Update game logic

    update(deltaTime);

    // Render game graphics

    draw();

    // Continue animation

    requestAnimationFrame(gameLoop);

}


/* 10. WINDOW RESIZE EVENT */

window.addEventListener("resize", resizeCanvas);


/* 11. START GAME */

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
