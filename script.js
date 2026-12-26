
const $ = id => document.getElementById(id);
const cv = $("c");
const cx = cv.getContext("2d");
const W = 1000;
const H = 560;

const DC = ["#4aa3ff", "#ffb020", "#b07cff"];
const DN = ["Northgate", "Central", "Harbour"];
const DS = ["▲", "●", "■"];

const TY = {
    X: { n: "Express", sp: 115, c: 3 },
    L: { n: "Local", sp: 85, c: 2 },
    F: { n: "Freight", sp: 58, c: 3 }
};

let N, E, T, P, S, A = [];
let sel = null;
let snd = true;
let vol = .8;
let hints = true;
let best = 0;
let menuT = 0;
let st = "menu";
let sc = 1;
let hudT = 0;
let rumT = 0;
let alT = 0;
let visualTime = 0;
let unlockedLevel = 0;

try {
    best = +localStorage.getItem("tn_best") || 0;
    unlockedLevel = Math.max(0, +localStorage.getItem("tn_unlocked") || 0);
} catch (e) { }

const ND = [
    ["E1", 40, 110, "e"],
    ["E2", 40, 450, "e"],
    ["E3", 40, 280, "e"],
    ["J1", 240, 110, "j"],
    ["J2", 240, 450, "j"],
    ["M", 420, 280, "m"],
    ["A", 420, 110, "p"],
    ["C", 420, 450, "p"],
    ["J3", 580, 280, "j"],
    ["T0", 760, 110, "m"],
    ["T2", 760, 450, "m"],
    ["S0", 960, 110, "s", 0],
    ["S1", 960, 280, "s", 1],
    ["S2", 960, 450, "s", 2]
];

const ED = [
    "E1>J1", "J1>A", "J1>M",
    "A>T0", "E2>J2", "J2>C",
    "J2>M", "C>T2", "M>J3",
    "J3>T0", "J3>S1", "J3>T2",
    "T0>S0", "T2>S2"
];

const LV = [
    {
        name: "Railway Operations",
        difficulty: "BEGINNER",
        time: 150,
        n: 8,
        gap: 13,
        req: 7,
        maxC: 3,
        ents: ["E1", "E2"],
        extra: [],
        shift: 0,
        dl: 32,
        hn: [
            [0, "Click a junction ring to throw its switch. The bright line shows the active route."],
            [9, "Match train colour to station: Northgate blue, Central orange, Harbour purple."],
            [20, "Click a signal to hold or release trains. Yellow warns of a conflict ahead."],
            [40, "Two trains meeting at a merge will collide. Hold one at its signal until the other clears."]
        ]
    },
    {
        name: "Network Under Pressure",
        difficulty: "EASY - MEDIUM",
        time: 185,
        n: 13,
        gap: 9,
        req: 11,
        maxC: 2,
        ents: ["E1", "E2", "E3"],
        extra: ["E3>M"],
        shift: 1,
        dl: 22,
        hn: [
            [0, "Three entries now feed one merge at M. Sequence them with signals."],
            [10, "Amber dashes warn a track will close. Re-route before it shuts."],
            [30, "Closed tracks hold trains at the junction: switch to an open route."]
        ]
    },
    {
        name: "Junction Chaos",
        difficulty: "MEDIUM",
        time: 200,
        n: 16,
        gap: 8,
        req: 14,
        maxC: 3,
        ents: ["E1", "E2", "E3"],
        extra: ["E3>M"],
        shift: 1,
        dl: 20,
        hn: [
            [0, "Heavy traffic is approaching. Watch all three entry points."],
            [15, "Plan your junction switches before trains reach the merge."],
            [35, "Use signals to prevent trains from entering occupied routes."],
            [60, "Keep deliveries moving. You need at least 14 successful deliveries."]
        ]
    },
    {
        name: "Express Rush",
        difficulty: "HARD",
        time: 220,
        n: 20,
        gap: 7,
        req: 17,
        maxC: 3,
        ents: ["E1", "E2", "E3"],
        extra: ["E3>M"],
        shift: 1,
        dl: 18,
        hn: [
            [0, "Express, local and freight trains are entering the network."],
            [12, "Express trains move faster. Check their routes early."],
            [30, "Track closures and busy junctions require careful signal control."],
            [55, "Avoid delays and wrong destinations to protect your score."]
        ]
    },
    {
        name: "Ultimate Rail Controller",
        difficulty: "EXPERT",
        time: 250,
        n: 25,
        gap: 6,
        req: 21,
        maxC: 2,
        ents: ["E1", "E2", "E3"],
        extra: ["E3>M"],
        shift: 1,
        dl: 16,
        hn: [
            [0, "Final mission: the entire network is under heavy pressure."],
            [12, "All three entry points are active. Watch for approaching trains."],
            [28, "Closures, fast trains and junction conflicts demand careful timing."],
            [50, "You need 21 successful deliveries and fewer than 2 collisions."]
        ]
    }
];
unlockedLevel = Math.min(unlockedLevel, LV.length - 1);
const LOGOSRC = "logo.png";
const LOGO = '<img class="mk" alt="Train Network" src="' + LOGOSRC + '">';

/* ---------------- AUDIO ---------------- */

let AC;

function beep(f, d, ty, v, f2, dl) {
    if (!snd) return;

    try {
        AC = AC || new AudioContext();

        if (AC.state === "suspended") AC.resume();

        const t = AC.currentTime + (dl || 0);
        const o = AC.createOscillator();
        const g = AC.createGain();

        o.type = ty || "sine";
        o.frequency.setValueAtTime(f, t);

        if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);

        g.gain.setValueAtTime((v || .08) * vol, t);
        g.gain.exponentialRampToValueAtTime(.001, t + d);

        o.connect(g);
        g.connect(AC.destination);

        o.start(t);
        o.stop(t + d);
    } catch (e) { }
}

const SFX = {
    sw: () => beep(240, .09, "square", .06),
    sig: () => beep(660, .07, "triangle"),

    horn: () => {
        beep(180, .4, "sawtooth", .05);
        beep(226, .4, "sawtooth", .05);
    },

    ok: () => {
        beep(523, .12);
        beep(784, .2, "sine", .08, 0, .12);
    },

    alarm: () => beep(880, .15, "square", .04),
    crash: () => beep(140, .6, "sawtooth", .12, 30),
    no: () => beep(150, .2, "square", .06),

    win: () => [523, 659, 784, 1047].forEach(
        (f, i) => beep(f, .25, "sine", .09, 0, i * .14)
    ),

    lose: () => [392, 330, 262, 196].forEach(
        (f, i) => beep(f, .3, "sawtooth", .06, 0, i * .2)
    )
};

/* ---------------- LEVEL BUILD ---------------- */

function build(l) {
    const d = LV[l];

    N = {};
    E = {};
    T = [];
    P = [];
    A = [];
    sel = null;

    ND.forEach(a => {
        N[a[0]] = {
            id: a[0],
            x: a[1],
            y: a[2],
            t: a[3],
            d: a[4],
            outs: [],
            sw: 0,
            sa: 0
        };
    });

    ED.concat(d.extra).forEach(k => {
        const [a, b] = k.split(">");
        const p = N[a];
        const q = N[b];
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const len = Math.hypot(dx, dy);

        E[k] = {
            id: k,
            a,
            b,
            x1: p.x,
            y1: p.y,
            x2: q.x,
            y2: q.y,
            len,
            ux: dx / len,
            uy: dy / len,
            ang: Math.atan2(dy, dx),
            sig: q.t == "m",
            hold: 0,
            closed: 0
        };

        p.outs.push(k);
    });

    Object.values(N).forEach(n => {
        if (n.outs.length) {
            const e = E[n.outs[0]];
            n.sa = Math.atan2(e.uy, e.ux);
        }
    });

    const sp = [];

    for (let i = 0; i < d.n; i++) {
        sp.push({
            t: 2 + i * d.gap,
            en: d.ents[(i + (i >> 1)) % d.ents.length],
            de: (i * 5 + l * 2 + (i >> 2)) % 3,
            ty: ["L", "X", "F"][(i * 2 + l) % 3],
            id: "T" + (101 + i)
        });
    }

    S = {
        l,
        sp,
        time: d.time,
        el: 0,
        score: 0,
        dl: 0,
        late: 0,
        cr: 0,
        wr: 0,
        over: 0,
        estop: 0,
        gs: 1,
        paused: 0,
        cl: {
            next: 16,
            warn: null,
            cur: null,
            end: 0
        },
        danger: 0,
        shake: 0
    };
}

const nextE = n => n.outs.length ? E[n.outs[n.sw]] : null;

const pos = t => {
    const e = E[t.e];

    return [
        e.x1 + e.ux * t.s,
        e.y1 + e.uy * t.s,
        e.ang
    ];
};

function sigS(e) {
    const nx = nextE(N[e.b]);

    if (nx && nx.closed) return "R";
    if (!e.sig) return null;
    if (e.hold) return "R";

    if (nx) {
        for (const o of T) {
            if (o.e !== e.id) {
                const oe = E[o.e];

                if (oe.b === e.b && oe.len - o.s < 130) return "Y";
                if (o.e === nx.id && o.s < 90) return "Y";
            }
        }
    }

    return "G";
}

function note(m, k) {
    A.unshift({ m, k: k || "i" });
    A.length = Math.min(A.length, 5);
}

function shift() {
    const s = S;
    const c = s.cl;

    if (!LV[s.l].shift) return;

    const L = [
        "J3>T0",
        "J3>T2",
        "J1>A",
        "J2>C",
        "J3>S1"
    ];

    if (!c.cur && !c.warn && s.el >= c.next - 5) {
        c.warn = L[Math.floor(s.el / 7) % L.length];

        note("Track " + c.warn.replace(">", " to ") + " closes in 5s", "w");
        SFX.alarm();
    }

    if (c.warn && s.el >= c.next) {
        c.cur = c.warn;
        E[c.cur].closed = 1;
        c.warn = null;
        c.end = s.el + 9;

        note("Track " + c.cur.replace(">", " to ") + " CLOSED", "d");
        SFX.crash();
    }

    if (c.cur && s.el >= c.end) {
        E[c.cur].closed = 0;

        note("Track " + c.cur.replace(">", " to ") + " reopened", "ok");

        c.cur = null;
        c.next = s.el + 12;
    }
}

/* ---------------- PARTICLES ---------------- */

function boom(x, y) {
    S.shake = .5;

    for (let i = 0; i < 40; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 30 + Math.random() * 120;

        P.push({
            x, y,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v,
            l: .6 + Math.random() * .6,
            c: ["#ff7a2a", "#ffd24a", "#fff", "#ff3b3b"][i % 4]
        });
    }
}

function spark(x, y, c) {
    for (let i = 0; i < 24; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 20 + Math.random() * 80;

        P.push({
            x, y,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v - 30,
            l: .8,
            c
        });
    }
}

/* ---------------- SIMULATION ---------------- */

function upd(dt) {
    const s = S;
    const d = LV[s.l];

    s.el += dt;
    s.time -= dt;

    for (const q of s.sp) {
        if (!q.on && s.el >= q.t) {
            const ek = N[q.en].outs[0];

            if (!T.some(t => t.e == ek && t.s < 70)) {
                q.on = 1;

                T.push({
                    id: q.id,
                    ty: q.ty,
                    de: q.de,
                    e: ek,
                    pe: [],
                    s: 0,
                    v: 0,
                    sp: TY[q.ty].sp,
                    wait: 0,
                    late: 0,
                    dl: s.el + 840 / TY[q.ty].sp + d.dl,
                    st: "Entering",
                    anim: Math.random() * 10,
                    wheel: 0
                });

                SFX.horn();
            }
        }
    }

    shift();

    for (const t of T) {
        const e = E[t.e];
        const nx = nextE(N[e.b]);

        let tg = t.sp;
        const sg = sigS(e);

        t.st = "Moving";
        t.anim += dt;
        t.wheel += t.v * dt * .16;

        if (sg == "R") {
            const g = e.len - 28 - t.s;

            tg = g <= .5 ? 0 : Math.min(tg, Math.sqrt(200 * g));
            t.st = g < 10 ? "Held at signal" : "Braking";

        } else if (sg == "Y") {
            tg *= .5;
            t.st = "Caution";
        }

        for (const o of T) {
            if (o != t) {
                let g = -1;

                if (o.e == t.e && o.s > t.s) {
                    g = o.s - t.s;
                } else if (nx && o.e == nx.id) {
                    g = e.len - t.s + o.s;
                }

                if (g >= 0 && g < 46) {
                    tg = Math.min(tg, g < 32 ? 0 : o.v);
                    t.st = "Following";
                }
            }
        }

        if (s.estop) {
            tg = 0;
            t.st = "Emergency stop";
        }

        const acceleration = tg < t.v ? 190 : 65;

        t.v += Math.max(
            -acceleration * dt,
            Math.min(acceleration * dt, tg - t.v)
        );

        t.v = Math.max(0, t.v);
        t.s += t.v * dt;

        if (t.v < 2) t.wait += dt;

        const ps = pos(t);

        if (t.v > 8 && Math.random() < dt * 7) {
            P.push({
                x: ps[0] - 8 * Math.cos(ps[2]),
                y: ps[1] - 8 * Math.sin(ps[2]),
                vx: (Math.random() - .5) * 10,
                vy: -14,
                l: 1,
                sm: 1
            });
        }

        if (t.v > 10 && t.st == "Braking" && Math.random() < dt * 18) {
            P.push({
                x: ps[0] - 12 * Math.cos(ps[2]),
                y: ps[1] + (Math.random() < .5 ? -6 : 6),
                vx: (Math.random() - .5) * 50,
                vy: (Math.random() - .5) * 50,
                l: .3,
                c: "#ffb84a"
            });
        }

        if (t.s >= e.len) {
            const n = N[e.b];

            if (n.t == "s") {
                t.rm = 1;
                arrive(t, n);

            } else if (nx) {
                t.s -= e.len;
                t.pe.unshift(t.e);
                t.pe.length = Math.min(t.pe.length, 5);
                t.e = nx.id;

            } else {
                t.s = e.len;
            }
        }

        if (s.el > t.dl && !t.late && !t.rm) {
            t.late = 1;
            s.late++;
            s.score -= 20;

            note(t.id + " is delayed (-20)", "w");
        }
    }

    s.danger = 0;

    for (let i = 0; i < T.length; i++) {
        for (let j = i + 1; j < T.length; j++) {
            const a = pos(T[i]);
            const b = pos(T[j]);
            const g = Math.hypot(a[0] - b[0], a[1] - b[1]);

            if (g < 14) {
                T[i].rm = T[j].rm = 1;

                s.cr++;
                s.score -= 150;

                boom((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);

                note("COLLISION " + T[i].id + " / " + T[j].id + " (-150)", "d");
                SFX.crash();

            } else if (g < 50 && T[i].e != T[j].e) {
                s.danger = 1;
            }
        }
    }

    if (s.danger && (alT -= dt) < 0) {
        alT = .8;
        SFX.alarm();
    }

    if (T.some(t => t.rm && sel == t)) sel = null;

    T = T.filter(t => !t.rm);

    P.forEach(p => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.l -= dt;
    });

    P = P.filter(p => p.l > 0);

    if (T.some(t => t.v > 5) && (rumT -= dt) < 0) {
        rumT = .4;
        beep(48, .15, "triangle", .03);
    }

    if (s.cr >= d.maxC) {
        return end(0, "Too many collisions");
    }

    if (s.time <= 0) {
        s.time = 0;
        return end(
            s.dl >= d.req,
            s.dl >= d.req ? "" : "Time ran out"
        );
    }

    if (s.sp.every(q => q.on) && !T.length) {
        end(
            s.dl >= d.req,
            "Not enough trains reached the right station"
        );
    }
}

function arrive(t, n) {
    const s = S;

    if (n.d == t.de) {
        let pt = 100;

        if (!t.late) pt += 50;
        if (t.wait < 8) pt += 25;

        s.score += pt;
        s.dl++;

        spark(n.x, n.y, DC[n.d]);

        P.push({
            x: n.x - 70,
            y: n.y - 14,
            vx: 0,
            vy: -28,
            l: 1.6,
            tx: "+" + pt
        });

        note(t.id + " delivered to " + DN[n.d] + " +" + pt, "ok");
        SFX.ok();

    } else {
        s.wr++;
        s.score -= 100;

        note(t.id + " arrived at the wrong station (-100)", "d");
        SFX.no();
    }
}

function flip(n) {
    if (T.some(t => {
        const e = E[t.e];

        return (e.b == n.id && e.len - t.s < 50) ||
            (e.a == n.id && t.s < 50);
    })) {
        note("Junction " + n.id + " occupied: switch locked", "w");
        return SFX.no();
    }

    let next = -1;

    for (let k = 1; k <= n.outs.length; k++) {
        const i = (n.sw + k) % n.outs.length;

        if (!E[n.outs[i]].closed) {
            next = i;
            break;
        }
    }

    if (next < 0 || next == n.sw) {
        note("No alternate open track at " + n.id, "w");
        return SFX.no();
    }

    n.sw = next;
    SFX.sw();
}

/* ---------------- MISSION COMPLETE SCREEN ---------------- */

function end(win, why) {
    const s = S;
    const d = LV[s.l];

    if (s.over) return;

    s.over = 1;
    st = "end";

    if (win) {
        s.score += Math.floor(s.time);

        if (s.l < LV.length - 1) {
            unlockedLevel = Math.max(unlockedLevel, s.l + 1);

            try {
                localStorage.setItem("tn_unlocked", unlockedLevel);
            } catch (e) { }
        }
    }

    const mx = d.req * 175;
    const r = s.score / mx;
    const rk = r >= .85 ? "S" : r >= .65 ? "A" : r >= .4 ? "B" : "C";
    const nb = s.score > best;

    if (nb) {
        best = s.score;

        try {
            localStorage.setItem("tn_best", best);
        } catch (e) { }
    }

    win ? SFX.win() : SFX.lose();

    const accuracy = Math.round(
        s.dl / Math.max(1, s.dl + s.wr + s.cr) * 100
    );

    const row = (label, value, icon) =>
        '<div class="result-row">' +
        '<span><i>' + icon + '</i>' + label + '</span>' +
        '<b>' + value + '</b></div>';

    const rankText = {
        S: "Outstanding railway management",
        A: "Excellent operational performance",
        B: "Good work, controller",
        C: "Keep practising and improve your network"
    };

    const finalLevel = s.l === LV.length - 1;

    ov(
        '<div class="mission-screen ' + (win ? "mission-win" : "mission-fail") + '">' +

            '<div class="mission-topline">' +
                '<span class="mission-dot"></span>' +
                'TRAIN NETWORK CONTROL SYSTEM' +
                '<span class="mission-dot"></span>' +
            '</div>' +

            '<div class="mission-icon">' +
                (win ? '✓' : '×') +
            '</div>' +

            '<div class="mission-kicker">' +
                (win ? 'OPERATIONS REPORT • SUCCESS' : 'OPERATIONS REPORT • FAILED') +
            '</div>' +

            '<h2>' +
                (win
                    ? (finalLevel ? 'CAMPAIGN COMPLETED' : 'MISSION ACCOMPLISHED')
                    : 'MISSION FAILED') +
            '</h2>' +

            '<p class="mission-description">' +
                (win
                    ? (finalLevel ? 'You have completed all five railway missions!' : rankText[rk])
                    : why) +
            '</p>' +

            (win
                ? '<div class="rank-panel">' +
                    '<span>PERFORMANCE RANK</span>' +
                    '<strong class="rank rank-' + rk + '">' + rk + '</strong>' +
                    '<small>' + rankText[rk] + '</small>' +
                  '</div>'
                : '') +

            '<div class="final-score-panel">' +
                '<span>FINAL NETWORK SCORE</span>' +
                '<strong>' + s.score.toLocaleString() + '</strong>' +
                (nb ? '<em>NEW PERSONAL BEST</em>' : '<small>BEST SCORE: ' + best.toLocaleString() + '</small>') +
            '</div>' +

            '<div class="mission-stats">' +
                row("Successful deliveries", s.dl + " / " + d.n, "✓") +
                row("Collision incidents", s.cr, "⚠") +
                row("Delayed trains", s.late, "◷") +
                row("Wrong destinations", s.wr, "↗") +
                row("Delivery accuracy", accuracy + "%", "◎") +
                (win ? row("Time remaining", fmt(s.time), "◷") : '') +
            '</div>' +

            '<div class="mission-progress">' +
                '<div><span>DELIVERY TARGET</span><b>' + Math.min(100, Math.round(s.dl / d.req * 100)) + '%</b></div>' +
                '<div class="mission-progress-track"><i style="width:' + Math.min(100, s.dl / d.req * 100) + '%"></i></div>' +
            '</div>' +

            '<div class="mission-actions">' +
                (win && s.l < LV.length - 1
                    ? '<button class="mission-primary" onclick="go(' + (s.l + 1) + ')">NEXT LEVEL <span>→</span></button>'
                    : '') +
                '<button class="mission-secondary" onclick="go(' + s.l + ')">' +
                    (win ? 'REPLAY LEVEL' : 'RETRY MISSION') +
                '</button>' +
                '<button class="mission-menu" onclick="menu()">MAIN MENU</button>' +
            '</div>' +

            '<div class="mission-footer">G0084 • RAIL CONTROL • MISSION ' + String(s.l + 1).padStart(2, "0") + '</div>' +
        '</div>'
    );
}

/* ---------------- BACKGROUND ---------------- */

const bg = document.createElement("canvas");
bg.width = W;
bg.height = H;

(function () {
    const g = bg.getContext("2d");

    const q = g.createLinearGradient(0, 0, 0, H);
    q.addColorStop(0, "#12213a");
    q.addColorStop(.55, "#0c192a");
    q.addColorStop(1, "#081321");

    g.fillStyle = q;
    g.fillRect(0, 0, W, H);

    let seed = 7;

    const rn = () => {
        seed = seed * 16807 % 2147483647;
        return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 28; i++) {
        const x = rn() * W;
        const y = rn() * H;
        const w = 22 + rn() * 45;
        const h = 18 + rn() * 38;

        g.fillStyle = i % 2 ? "#15263a" : "#182b40";
        g.fillRect(x, y, w, h);

        g.fillStyle = "#263b51";
        g.fillRect(x, y, w, 3);

        for (let j = 0; j < 4; j++) {
            g.fillStyle = "rgba(255,205,115,.18)";
            g.fillRect(x + 5 + j * 9, y + 8, 4, 5);
        }
    }

    for (let i = 0; i < 1800; i++) {
        g.fillStyle = "rgba(160,180,205," + (rn() * .055) + ")";
        g.fillRect(rn() * W, rn() * H, 1.5, 1.5);
    }

    const segments = ED.concat("E3>M").map(k => {
        const [a, b] = k.split(">");
        const p = ND.find(n => n[0] == a);
        const q = ND.find(n => n[0] == b);

        return [p[1], p[2], q[1], q[2]];
    });

    const dist = (x, y) => Math.min(...segments.map(([a, b, c, d]) => {
        const l = Math.hypot(c - a, d - b);
        const t = Math.max(0, Math.min(
            1,
            ((x - a) * (c - a) + (y - b) * (d - b)) / (l * l)
        ));

        return Math.hypot(
            x - a - t * (c - a),
            y - b - t * (d - b)
        );
    }));

    for (let i = 0; i < 75; i++) {
        let x = rn() * W;
        let y = rn() * H;

        if (dist(x, y) < 35) continue;

        g.fillStyle = "#07101b";
        g.beginPath();
        g.arc(x + 3, y + 4, 10, 0, Math.PI * 2);
        g.fill();

        g.fillStyle = "#17402c";
        g.beginPath();
        g.arc(x, y, 9, 0, Math.PI * 2);
        g.fill();

        g.fillStyle = "#286144";
        g.beginPath();
        g.arc(x - 2, y - 2, 5, 0, Math.PI * 2);
        g.fill();
    }

    const shade = g.createRadialGradient(W / 2, H / 2, 240, W / 2, H / 2, 680);
    shade.addColorStop(0, "rgba(0,0,0,0)");
    shade.addColorStop(1, "rgba(0,0,0,.52)");

    g.fillStyle = shade;
    g.fillRect(0, 0, W, H);
})();

/* ---------------- DRAW HELPERS ---------------- */

function rr(x, y, w, h, r) {
    cx.beginPath();

    if (cx.roundRect) {
        cx.roundRect(x, y, w, h, r);
    } else {
        cx.rect(x, y, w, h);
    }
}

function path(e) {
    cx.beginPath();
    cx.moveTo(e.x1, e.y1);
    cx.lineTo(e.x2, e.y2);
}

function line(x1, y1, x2, y2, color, width) {
    cx.beginPath();
    cx.moveTo(x1, y1);
    cx.lineTo(x2, y2);
    cx.strokeStyle = color;
    cx.lineWidth = width;
    cx.stroke();
}

/* ---------------- RAILWAY TRACK GRAPHICS ---------------- */

function drawTrack(e) {
    const dx = e.x2 - e.x1;
    const dy = e.y2 - e.y1;
    const len = e.len;
    const nx = -dy / len;
    const ny = dx / len;

    path(e);
    cx.strokeStyle = "#080e18";
    cx.lineWidth = 27;
    cx.lineCap = "round";
    cx.stroke();

    path(e);
    cx.strokeStyle = "#343b45";
    cx.lineWidth = 22;
    cx.stroke();

    path(e);
    cx.strokeStyle = "#51483d";
    cx.lineWidth = 16;
    cx.stroke();

    for (let d = 9; d < len - 5; d += 13) {
        const x = e.x1 + e.ux * d;
        const y = e.y1 + e.uy * d;

        for (let side = -1; side <= 1; side += 2) {
            const ox = x + nx * side * (7 + Math.sin(d * .17) * 1.5);
            const oy = y + ny * side * (7 + Math.sin(d * .17) * 1.5);

            cx.fillStyle = "#746b5b";
            cx.fillRect(ox - 1, oy - 1, 2, 2);
        }
    }

    for (let d = 5; d < len - 3; d += 12) {
        const x = e.x1 + e.ux * d;
        const y = e.y1 + e.uy * d;

        cx.save();
        cx.translate(x, y);
        cx.rotate(e.ang);

        cx.fillStyle = "#111820";
        cx.fillRect(-3, -11, 7, 22);

        cx.fillStyle = "#6f5945";
        cx.fillRect(-2.5, -10, 5, 20);

        cx.fillStyle = "#a18a6c";
        cx.fillRect(-2, -9, 4, 18);

        cx.fillStyle = "#30333a";
        cx.fillRect(-3, -6, 6, 1.3);
        cx.fillRect(-3, 5, 6, 1.3);

        cx.restore();
    }

    [-3.7, 3.7].forEach(o => {
        line(
            e.x1 + nx * o,
            e.y1 + ny * o + 1.5,
            e.x2 + nx * o,
            e.y2 + ny * o + 1.5,
            "#05080e",
            3.5
        );
    });

    [-3.7, 3.7].forEach(o => {
        line(
            e.x1 + nx * o,
            e.y1 + ny * o,
            e.x2 + nx * o,
            e.y2 + ny * o,
            "#aab6c5",
            2.6
        );

        line(
            e.x1 + nx * o - .5,
            e.y1 + ny * o - .5,
            e.x2 + nx * o - .5,
            e.y2 + ny * o - .5,
            "#e0e8ef",
            .8
        );
    });

    cx.lineCap = "butt";
}

/* ---------------- TRAIN GRAPHICS ---------------- */

function at(t, d) {
    const l = [t.e].concat(t.pe || []);
    let i = 0;
    let s = t.s - d;
    let e = E[l[0]];

    while (s < 0 && i + 1 < l.length) {
        e = E[l[++i]];
        s += e.len;
    }

    s = Math.max(0, Math.min(e.len, s));

    return [
        e.x1 + e.ux * s,
        e.y1 + e.uy * s
    ];
}

function car(x, y, a, col, loco, ty, i, last, wheelPhase) {
    cx.save();
    cx.translate(x, y);
    cx.rotate(a);

    const freight = ty == "F";
    const width = loco ? 34 : 29;

    cx.fillStyle = "rgba(0,0,0,.48)";
    rr(-16, -5, width + 4, 14, 4);
    cx.fill();

    const wheels = [-9, 9];

    wheels.forEach(wx => {
        cx.fillStyle = "#10151d";

        [-7, 7].forEach(wy => {
            cx.beginPath();
            cx.arc(wx, wy, 3.1, 0, Math.PI * 2);
            cx.fill();

            cx.strokeStyle = "#9aa4b2";
            cx.lineWidth = .8;
            cx.beginPath();
            cx.arc(wx, wy, 1.5, 0, Math.PI * 2);
            cx.stroke();
        });
    });

    if (loco) {
        const body = cx.createLinearGradient(0, -9, 0, 9);
        body.addColorStop(0, "#f4f7fb");
        body.addColorStop(.25, col);
        body.addColorStop(.72, col);
        body.addColorStop(1, "#182337");

        cx.fillStyle = body;
        cx.beginPath();
        cx.moveTo(-15, -7);
        cx.lineTo(9, -7);
        cx.quadraticCurveTo(18, -6, 19, 0);
        cx.quadraticCurveTo(18, 6, 9, 7);
        cx.lineTo(-15, 7);
        cx.closePath();
        cx.fill();

        cx.strokeStyle = "#dce8f5";
        cx.lineWidth = .8;
        cx.stroke();

        cx.fillStyle = "#10253c";
        cx.beginPath();
        cx.moveTo(9, -5);
        cx.lineTo(16, -3);
        cx.lineTo(16, 3);
        cx.lineTo(9, 5);
        cx.closePath();
        cx.fill();

        cx.fillStyle = "#8dbbe5";
        cx.fillRect(10, -3.5, 4, 1.3);

        cx.fillStyle = "#d7e0e9";
        cx.fillRect(17, -3, 2, 6);

        cx.shadowColor = "#fff0ad";
        cx.shadowBlur = 10;
        cx.fillStyle = "#fff8d8";

        [-3.5, 3.5].forEach(wy => {
            cx.beginPath();
            cx.arc(18, wy, 1.5, 0, Math.PI * 2);
            cx.fill();
        });

        cx.shadowBlur = 0;

        cx.fillStyle = "#132d49";

        for (let k = 0; k < 3; k++) {
            cx.fillRect(-9 + k * 5.5, -5, 3.5, 3);
        }

        cx.fillStyle = "#f5f7fb";
        cx.fillRect(-12, 3.3, 25, 1.5);

    } else {
        const body = cx.createLinearGradient(0, -7, 0, 7);
        body.addColorStop(0, "#e7edf6");
        body.addColorStop(.25, col);
        body.addColorStop(.8, col);
        body.addColorStop(1, "#111b2a");

        cx.fillStyle = body;

        if (freight) {
            rr(-14, -6.5, 28, 13, 1);
        } else {
            rr(-14, -6.5, 28, 13, 3);
        }

        cx.fill();

        cx.strokeStyle = "rgba(255,255,255,.55)";
        cx.lineWidth = .7;
        cx.stroke();

        if (freight) {
            cx.strokeStyle = "rgba(12,20,32,.6)";
            cx.lineWidth = 1;

            for (let k = 0; k < 7; k++) {
                line(-11 + k * 3.5, -5, -11 + k * 3.5, 5, "rgba(12,20,32,.6)", 1);
            }

            cx.fillStyle = "rgba(255,255,255,.55)";
            cx.fillRect(-11, -4.8, 20, 1.1);

        } else {
            for (let k = 0; k < 5; k++) {
                cx.fillStyle = "#122a43";
                rr(-11 + k * 4.5, -4.6, 3.2, 3.4, .7);
                cx.fill();

                cx.fillStyle = "rgba(155,205,245,.55)";
                cx.fillRect(-10.5 + k * 4.5, -4.2, 1, 2.2);
            }

            cx.fillStyle = "#f4f7fb";
            cx.fillRect(-12, 3.6, 24, 1.3);
        }
    }

    cx.fillStyle = "rgba(255,255,255,.2)";
    cx.fillRect(-13, -6.3, 24, 1);

    cx.fillStyle = "#202a38";
    cx.fillRect(-3, -8, 7, 1.5);

    cx.fillStyle = "#687482";
    cx.fillRect(-17, -1, 3, 2);

    if (last) {
        cx.shadowColor = "#ff3838";
        cx.shadowBlur = 7;
        cx.fillStyle = "#ff4747";
        cx.fillRect(-15, -4, 2, 2.5);
        cx.fillRect(-15, 2, 2, 2.5);
        cx.shadowBlur = 0;
    }

    cx.restore();
}

function trainT(t, col, n) {
    const h = at(t, 0);
    const f = at(t, 5);
    const r = at(t, 25);
    const a = Math.atan2(f[1] - r[1], f[0] - r[0]);

    cx.save();
    cx.translate(h[0], h[1]);
    cx.rotate(a);

    const pulse = .28 + .06 * Math.sin(visualTime * 5);
    const beam = cx.createLinearGradient(0, 0, 100, 0);

    beam.addColorStop(0, "rgba(255,240,180," + pulse + ")");
    beam.addColorStop(1, "rgba(255,240,180,0)");

    cx.fillStyle = beam;
    cx.beginPath();
    cx.moveTo(10, -3);
    cx.lineTo(100, -23);
    cx.lineTo(100, 23);
    cx.lineTo(10, 3);
    cx.closePath();
    cx.fill();

    cx.restore();

    for (let i = n; i >= 0; i--) {
        const p = at(t, 30 * i + 5);
        const q = at(t, 30 * i + 25);
        const angle = Math.atan2(p[1] - q[1], p[0] - q[0]);

        const bob = Math.sin(t.anim * 12 - i * .7) * Math.min(.45, t.v / 180);

        car(
            (p[0] + q[0]) / 2,
            (p[1] + q[1]) / 2 + bob,
            angle,
            col,
            !i,
            t.ty,
            i,
            i == n,
            t.wheel
        );
    }
}

/* ---------------- STATIONS ---------------- */

function station(n) {
    const c = DC[n.d];
    const x = n.x;
    const y = n.y;
    const t = visualTime;

    const gl = cx.createRadialGradient(x - 35, y - 20, 8, x - 35, y - 20, 120);
    gl.addColorStop(0, c + "35");
    gl.addColorStop(1, c + "00");

    cx.fillStyle = gl;
    cx.fillRect(x - 155, y - 110, 235, 170);

    cx.fillStyle = "rgba(0,0,0,.35)";
    rr(x - 111, y - 32, 154, 27, 4);
    cx.fill();

    const platform = cx.createLinearGradient(0, y - 31, 0, y - 7);
    platform.addColorStop(0, "#aeb9c8");
    platform.addColorStop(.45, "#768397");
    platform.addColorStop(1, "#3c4a5f");

    cx.fillStyle = platform;
    rr(x - 108, y - 34, 150, 23, 3);
    cx.fill();

    cx.strokeStyle = "rgba(18,30,46,.35)";
    cx.lineWidth = 1;

    for (let k = 0; k < 13; k++) {
        line(x - 105 + k * 12, y - 33, x - 105 + k * 12, y - 12, "rgba(18,30,46,.35)", 1);
    }

    cx.fillStyle = "#ffd34f";
    cx.fillRect(x - 107, y - 14, 148, 2);

    for (let k = 0; k < 15; k++) {
        cx.fillStyle = k % 2 ? "#f3f5f7" : "#f5bd36";
        cx.fillRect(x - 105 + k * 10, y - 10, 5, 2);
    }

    cx.fillStyle = "rgba(0,0,0,.4)";
    rr(x - 103, y - 81, 138, 36, 4);
    cx.fill();

    const wall = cx.createLinearGradient(0, y - 82, 0, y - 45);
    wall.addColorStop(0, "#354761");
    wall.addColorStop(1, "#18283d");

    cx.fillStyle = wall;
    rr(x - 106, y - 84, 138, 36, 4);
    cx.fill();

    cx.strokeStyle = "#70839e";
    cx.lineWidth = 1;
    cx.stroke();

    cx.fillStyle = "#243750";
    cx.beginPath();
    cx.moveTo(x - 112, y - 82);
    cx.lineTo(x - 93, y - 96);
    cx.lineTo(x + 27, y - 96);
    cx.lineTo(x + 39, y - 82);
    cx.closePath();
    cx.fill();

    cx.strokeStyle = "#6d829d";
    cx.stroke();

    line(x - 91, y - 94, x + 26, y - 94, "#9fb4ce", 1);

    for (let k = 0; k < 5; k++) {
        const wx = x - 95 + k * 25;

        cx.fillStyle = "#101d2e";
        rr(wx, y - 73, 15, 17, 2);
        cx.fill();

        cx.fillStyle = "rgba(255,211,130,.8)";
        rr(wx + 2, y - 71, 11, 13, 1);
        cx.fill();

        cx.fillStyle = "rgba(255,255,255,.2)";
        cx.fillRect(wx + 3, y - 70, 2, 11);
    }

    cx.shadowColor = c;
    cx.shadowBlur = 10;
    cx.fillStyle = c;
    rr(x - 78, y - 108, 100, 17, 4);
    cx.fill();
    cx.shadowBlur = 0;

    cx.fillStyle = "#07101e";
    cx.font = "bold 10px Orbitron, sans-serif";
    cx.textAlign = "center";
    cx.fillText(DN[n.d].toUpperCase(), x - 28, y - 96);
    cx.textAlign = "left";

    cx.fillStyle = "#10243b";
    rr(x + 15, y - 48, 26, 14, 3);
    cx.fill();

    cx.fillStyle = "#f8d98b";
    cx.font = "bold 8px sans-serif";
    cx.textAlign = "center";
    cx.fillText("P" + (n.d + 1), x + 28, y - 38);
    cx.textAlign = "left";

    for (let k = 0; k < 2; k++) {
        const lx = x - 77 + k * 90;

        line(lx, y - 35, lx, y - 70, "#8394aa", 2);
        line(lx - 5, y - 70, lx + 5, y - 70, "#a9b8c9", 2);

        const glow = cx.createRadialGradient(lx, y - 67, 1, lx, y - 67, 23);
        glow.addColorStop(0, "rgba(255,231,166,.28)");
        glow.addColorStop(1, "rgba(255,231,166,0)");

        cx.fillStyle = glow;
        cx.fillRect(lx - 23, y - 90, 46, 46);

        cx.shadowColor = "#ffe6a5";
        cx.shadowBlur = 8;
        cx.fillStyle = "#fff1c1";
        cx.beginPath();
        cx.arc(lx, y - 67, 2, 0, Math.PI * 2);
        cx.fill();
        cx.shadowBlur = 0;
    }

    const people = ["#e8b4a0", "#9fc3e8", "#f2d36b", "#c9a3e8"];

    for (let k = 0; k < 7; k++) {
        const px = x - 30 + ((k * 29 + n.d * 17) % 64);
        const py = y - 23 + Math.sin(t * 2 + k) * .6;

        cx.fillStyle = people[k % people.length];
        cx.beginPath();
        cx.arc(px, py, 2, 0, Math.PI * 2);
        cx.fill();

        cx.fillStyle = "#263a52";
        cx.fillRect(px - 1.3, py + 2, 2.6, 5);
    }

    cx.fillStyle = "#aeb9c8";
    cx.fillRect(x + 7, y - 8, 2, 18);

    cx.fillStyle = "#17263a";
    rr(x + 2, y - 17, 12, 12, 3);
    cx.fill();

    cx.fillStyle = c;
    cx.shadowColor = c;
    cx.shadowBlur = 8;
    cx.beginPath();
    cx.arc(x + 8, y - 11, 2.7, 0, Math.PI * 2);
    cx.fill();
    cx.shadowBlur = 0;
}

/* ---------------- JUNCTION GRAPHICS ---------------- */

function junction(n) {
    const pulse = .5 + .5 * Math.sin(visualTime * 3);
    const e = nextE(n);

    cx.fillStyle = "#080f1b";
    cx.beginPath();
    cx.arc(n.x, n.y, 18, 0, Math.PI * 2);
    cx.fill();

    cx.strokeStyle = "#7588a4";
    cx.lineWidth = 2;
    cx.stroke();

    if (e) {
        cx.shadowColor = "#4aa3ff";
        cx.shadowBlur = 8 + pulse * 6;

        line(
            n.x,
            n.y,
            n.x + e.ux * 78,
            n.y + e.uy * 78,
            "rgba(74,163,255,.75)",
            3
        );

        cx.shadowBlur = 0;
    }

    const active = E[n.outs[n.sw]];

    if (active) {
        const target = Math.atan2(active.uy, active.ux);
        let delta = target - n.sa;

        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;

        n.sa += delta * Math.min(1, .16);
        if (Math.abs(delta) < .005) n.sa = target;

        line(
            n.x,
            n.y,
            n.x + Math.cos(n.sa) * 22,
            n.y + Math.sin(n.sa) * 22,
            "#f5f8ff",
            3
        );
    }

    cx.beginPath();
    cx.arc(n.x, n.y, 13, 0, Math.PI * 2);
    cx.strokeStyle = "rgba(74,163,255," + (.5 + .45 * pulse) + ")";
    cx.lineWidth = 2;
    cx.stroke();

    cx.fillStyle = "#c8d7ed";
    cx.font = "bold 10px Orbitron, sans-serif";
    cx.textAlign = "center";
    cx.fillText(n.id, n.x, n.y - 21);
    cx.textAlign = "left";
}

/* ---------------- ANIMATED SIGNALS ---------------- */

function drawSignal(e) {
    const state = sigS(e);
    const p = sp(e);
    const pulse = .5 + .5 * Math.sin(visualTime * 5);
    const blink = Math.sin(visualTime * 9) > 0;

    line(
        e.x2 - e.ux * 40,
        e.y2 - e.uy * 40,
        p[0],
        p[1] + 14,
        "#64758b",
        2.5
    );

    cx.fillStyle = "#182638";
    rr(p[0] - 7, p[1] + 10, 14, 4, 2);
    cx.fill();

    cx.fillStyle = "#080d16";
    rr(p[0] - 8, p[1] - 17, 16, 34, 5);
    cx.fill();

    cx.strokeStyle = "#63758d";
    cx.lineWidth = 1;
    cx.stroke();

    const lights = [
        ["R", "#ff4545"],
        ["Y", "#ffb020"],
        ["G", "#2fd06b"]
    ];

    lights.forEach(([key, color], i) => {
        const y = p[1] - 10 + i * 10;
        const active = state == key;
        const flashing = active && (key == "Y" || key == "R") && blink;

        cx.fillStyle = "#18202c";
        cx.beginPath();
        cx.arc(p[0], y, 4.2, 0, Math.PI * 2);
        cx.fill();

        cx.fillStyle = active && !flashing ? color : "#303946";

        if (active) {
            cx.shadowColor = color;
            cx.shadowBlur = 9 + pulse * 8;
        }

        cx.beginPath();
        cx.arc(p[0], y, active ? 3.2 : 2.8, 0, Math.PI * 2);
        cx.fill();
        cx.shadowBlur = 0;

        if (active) {
            cx.strokeStyle = color;
            cx.globalAlpha = .3 + pulse * .35;
            cx.beginPath();
            cx.arc(p[0], y, 6 + pulse * 2, 0, Math.PI * 2);
            cx.stroke();
            cx.globalAlpha = 1;
        }
    });

    cx.fillStyle = state == "R" ? "#ff8585" : state == "Y" ? "#ffd16a" : "#83f2a8";
    cx.font = "bold 8px Rajdhani, sans-serif";
    cx.textAlign = "center";
    cx.fillText(state == "R" ? "STOP" : state == "Y" ? "CAUTION" : "GO", p[0], p[1] + 27);
    cx.textAlign = "left";

    if (e.hold) {
        cx.fillStyle = "#ff4545";
        cx.font = "bold 9px sans-serif";
        cx.fillText("HOLD", p[0] + 12, p[1] - 10);
    }
}

function sp(e) {
    return [
        e.x2 - e.ux * 40 - e.uy * 18,
        e.y2 - e.uy * 40 + e.ux * 18
    ];
}

/* ---------------- MAIN RENDER ---------------- */

function draw() {
    cx.setTransform(sc, 0, 0, sc, 0, 0);

    if (S && S.shake > 0) {
        S.shake = Math.max(0, S.shake - .016);

        cx.translate(
            (Math.random() - .5) * 10 * S.shake,
            (Math.random() - .5) * 10 * S.shake
        );
    }

    cx.drawImage(bg, 0, 0);

    if (!E) return;

    const es = Object.values(E);
    const now = visualTime;

    es.forEach(drawTrack);

    Object.values(N).forEach(n => {
        if (n.t == "j") {
            junction(n);

        } else if (n.t == "e") {
            cx.fillStyle = "#9fb2ce";
            cx.font = "bold 10px Orbitron, sans-serif";
            cx.fillText("ENTRY " + n.id, n.x - 4, n.y - 19);

            cx.fillStyle = "#4aa3ff";
            cx.beginPath();
            cx.arc(n.x, n.y, 5, 0, Math.PI * 2);
            cx.fill();

            cx.strokeStyle = "#c6e1ff";
            cx.lineWidth = 1;
            cx.stroke();

        } else if (n.t == "s") {
            station(n);
        }
    });

    es.forEach(e => {
        const mx = (e.x1 + e.x2) / 2;
        const my = (e.y1 + e.y2) / 2;

        if (e.closed) {
            path(e);
            cx.strokeStyle = "rgba(255,69,69,.85)";
            cx.lineWidth = 9;
            cx.setLineDash([8, 8]);
            cx.stroke();
            cx.setLineDash([]);

            cx.fillStyle = "#fff";
            cx.font = "bold 18px sans-serif";
            cx.textAlign = "center";
            cx.fillText("×", mx, my + 6);
            cx.textAlign = "left";
        }

        if (S.cl.warn == e.id) {
            path(e);
            cx.strokeStyle = "rgba(255,176,32," + (.35 + .5 * Math.sin(now * 8)) + ")";
            cx.lineWidth = 8;
            cx.setLineDash([6, 8]);
            cx.stroke();
            cx.setLineDash([]);
        }

        if (e.sig) drawSignal(e);
    });

    T.forEach(t => {
        const p = pos(t);
        const type = TY[t.ty];
        const c = DC[t.de];

        trainT(t, c, type.c);

        cx.font = "bold 9px Rajdhani, sans-serif";
        cx.textAlign = "center";
        cx.fillStyle = "#ffffff";
        cx.shadowColor = "#000";
        cx.shadowBlur = 4;
        cx.fillText(DS[t.de] + " " + t.id, p[0], p[1] - 16);
        cx.shadowBlur = 0;
        cx.textAlign = "left";

        if (t == sel) {
            const pulse = .5 + .5 * Math.sin(now * 5);

            cx.beginPath();
            cx.arc(p[0], p[1], 22 + pulse * 2, 0, Math.PI * 2);
            cx.strokeStyle = "rgba(255,255,255," + (.55 + pulse * .4) + ")";
            cx.lineWidth = 1.5;
            cx.setLineDash([4, 4]);
            cx.stroke();
            cx.setLineDash([]);

            cx.fillStyle = "#fff";
            cx.font = "bold 9px sans-serif";
            cx.fillText("SELECTED", p[0] - 24, p[1] + 30);
        }
    });

    if (S.danger) {
        cx.fillStyle = "rgba(255,50,50," + (.035 + .045 * Math.sin(now * 10)) + ")";
        cx.fillRect(0, 0, W, H);
    }

    for (let i = 0; i < 3; i++) {
        const x = ((now * 27 + i * 420) % 1400) - 200;

        const glow = cx.createRadialGradient(x, 120 + i * 170, 5, x, 120 + i * 170, 150);
        glow.addColorStop(0, "rgba(80,145,210,.045)");
        glow.addColorStop(1, "rgba(80,145,210,0)");

        cx.fillStyle = glow;
        cx.fillRect(x - 150, 70 + i * 170, 300, 100);
    }

    P.forEach(p => {
        if (p.tx) {
            cx.globalAlpha = Math.min(1, p.l);
            cx.fillStyle = "#ffd24a";
            cx.font = "bold 18px Orbitron, sans-serif";
            cx.textAlign = "center";
            cx.fillText(p.tx, p.x, p.y);
            cx.textAlign = "left";

        } else if (p.sm) {
            cx.globalAlpha = Math.max(0, p.l) * .3;
            cx.fillStyle = "#cfd6e2";
            cx.beginPath();
            cx.arc(p.x, p.y, 3 + (1 - p.l) * 7, 0, Math.PI * 2);
            cx.fill();

        } else {
            cx.globalAlpha = Math.max(0, p.l);
            cx.fillStyle = p.c;
            cx.fillRect(p.x, p.y, 3, 3);
        }
    });

    cx.globalAlpha = 1;

    if (S.paused) {
        cx.fillStyle = "rgba(0,5,14,.72)";
        cx.fillRect(0, 0, W, H);

        cx.textAlign = "center";
        cx.fillStyle = "#fff";
        cx.font = "800 42px Orbitron, sans-serif";
        cx.fillText("PAUSED", W / 2, H / 2 - 5);

        cx.fillStyle = "#a9c2e5";
        cx.font = "16px Rajdhani, sans-serif";
        cx.fillText("Press SPACE or click RESUME to continue", W / 2, H / 2 + 28);
        cx.textAlign = "left";
    }
}

/* ---------------- HUD ---------------- */

const fmt = s =>
    Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

function ov(html) {
    $("ov").innerHTML = html;
    $("ov").className = "show";
}

function hide() {
    $("ov").className = "";
}

function hud() {
    if (!S) return;

    const s = S;
    const d = LV[s.l];

    $("hl").textContent = "Level " + (s.l + 1) + ": " + d.name;
    $("hs").textContent = s.score;
    $("ht").textContent = fmt(s.time);
    $("ht").style.color = s.time < 20 ? "var(--r)" : "";
    $("hd").textContent = s.dl + "/" + d.req;
    $("hc").textContent = s.cr + "/" + d.maxC;

    const pc = Math.round((s.dl + s.wr + s.cr * 2) / d.n * 100);

    $("obj").innerHTML =
        '<div class="row"><span>Deliver ' + d.req + ' of ' + d.n + ' trains</span><b class="' +
        (s.dl >= d.req ? "ok" : "") + '">' + s.dl + '</b></div>' +

        '<div class="row"><span>Under ' + d.maxC + ' collisions</span><b>' + s.cr + '</b></div>' +

        '<div class="row"><span>Delayed / best</span><b>' + s.late + ' / ' + best + '</b></div>' +

        '<div class="bar"><i style="width:' + Math.min(100, pc) + '%"></i></div>' +

        '<small style="color:var(--mu)">Level completion ' + Math.min(100, pc) + '%</small>';

    $("inc").innerHTML = s.sp.filter(q => !q.on).slice(0, 4).map(q =>
        '<div class="row"><span><i class="chip" style="background:' + DC[q.de] + '"></i>' +
        q.id + ' ' + TY[q.ty].n + '</span><span>' +
        q.en + ' → ' + DN[q.de] + ' (' +
        Math.max(0, Math.ceil(q.t - s.el)) + 's)</span></div>'
    ).join("") || '<div class="row">All trains dispatched</div>';

    $("net").innerHTML =
        '<div class="row"><span>Active trains</span><b>' + T.length + '</b></div>' +

        Object.values(N).filter(n => n.t == "j").map(n =>
            '<div class="row"><span>Switch ' + n.id + '</span><b>→ ' + nextE(n).b + '</b></div>'
        ).join("") +

        '<div class="row"><span>Network</span><b class="' +
        (s.danger ? "d" : s.estop ? "w" : "ok") + '">' +
        (s.danger ? "COLLISION RISK" : s.estop ? "E-STOP" : "Normal") +
        '</b></div>';

    $("al").innerHTML = A.map(a =>
        '<div class="' + ({ w: "w", d: "d", ok: "ok" }[a.k] || "") + '">' +
        a.m + '</div>'
    ).join("");

    let h = "";

    if (hints) {
        for (const q of d.hn) {
            if (s.el >= q[0]) h = q[1];
        }
    }

    $("hint").style.display = hints ? "flex" : "none";
    $("hint").innerHTML =
        '<b>TIP</b><span>' +
        (h || "Keep every train moving and clear of conflicts.") +
        '</span>';

    const t = sel && T.includes(sel) ? sel : null;

    if (!t) {
        $("ti").innerHTML =
            '<span style="color:var(--mu)">Click a train to inspect it. Click junctions to switch, signals to hold or release.</span>';
        return;
    }

    const e = E[t.e];
    let dist = e.len - t.s;
    let n = N[e.b];
    let ok = 0;

    for (let i = 0; i < 9 && n; i++) {
        if (n.t == "s") {
            ok = n.d == t.de;
            break;
        }

        const x = nextE(n);
        if (!x) break;

        dist += x.len;
        n = N[x.b];
    }

    $("ti").innerHTML =
        '<b><i class="chip" style="background:' + DC[t.de] + '"></i>' +
        t.id + ' ' + TY[t.ty].n + '</b> → ' +
        DN[t.de] + ' &nbsp; ' +
        Math.round(t.v * 1.4) + ' km/h &nbsp; ' +
        t.st + ' &nbsp; ETA ' +
        Math.ceil(dist / Math.max(t.sp * .8, 20)) +
        's &nbsp; Route: <b class="' + (ok ? "ok" : "d") + '">' +
        (ok ? "correct" : "wrong destination") +
        '</b> &nbsp; Due ' + fmt(Math.max(0, t.dl - S.el));
}

/* ---------------- RESIZE ---------------- */

function rs() {
    const bx = $("cv");
    const d = window.devicePixelRatio || 1;

    const w = innerWidth > 800
        ? Math.max(300, Math.min(bx.clientWidth, (bx.clientHeight - 2) * W / H))
        : bx.clientWidth;

    cv.style.width = w + "px";
    cv.style.height = w * H / W + "px";

    cv.width = w * d;
    cv.height = w * H / W * d;

    sc = w * d / W;
}

addEventListener("resize", rs);

/* ---------------- POINTER CONTROLS ---------------- */

cv.addEventListener("pointerdown", ev => {
    if (st != "play" || S.paused || S.over) return;

    if (AC && AC.state === "suspended") AC.resume();

    const r = cv.getBoundingClientRect();
    const x = (ev.clientX - r.left) * W / r.width;
    const y = (ev.clientY - r.top) * H / r.height;

    for (const n of Object.values(N)) {
        if (n.t == "j" && Math.hypot(n.x - x, n.y - y) < 24) {
            return flip(n);
        }
    }

    for (const e of Object.values(E)) {
        if (e.sig) {
            const p = sp(e);

            if (Math.hypot(p[0] - x, p[1] - y) < 18) {
                e.hold = !e.hold;
                SFX.sig();

                note(
                    "Signal " + e.id.replace(">", "→") +
                    (e.hold ? " set RED" : " released"),
                    "i"
                );

                return;
            }
        }
    }

    let b = null;
    let bd = 26;

    for (const t of T) {
        const p = pos(t);
        const d = Math.hypot(p[0] - x, p[1] - y);

        if (d < bd) {
            bd = d;
            b = t;
        }
    }

    sel = b;
});

cv.addEventListener("pointermove", ev => {
    if (st != "play") return;

    const r = cv.getBoundingClientRect();
    const x = (ev.clientX - r.left) * W / r.width;
    const y = (ev.clientY - r.top) * H / r.height;

    cv.style.cursor =
        Object.values(N).some(n =>
            n.t == "j" && Math.hypot(n.x - x, n.y - y) < 24
        ) ||

        Object.values(E).some(e =>
            e.sig && Math.hypot(sp(e)[0] - x, sp(e)[1] - y) < 18
        ) ||

        T.some(t => {
            const p = pos(t);
            return Math.hypot(p[0] - x, p[1] - y) < 26;
        })
            ? "pointer"
            : "default";
});

/* ---------------- MENU SCREENS ---------------- */

function menu() {
    st = "menu";
    build(0);

    ov(
        '<div class="pn">' +
        LOGO +
        '<h1>TRAIN NETWORK</h1>' +
        '<div class="sub">MASTER THE TRACKS. PREVENT THE CHAOS.</div>' +
        '<button onclick="go(0)">Play Game</button>' +
        '<button onclick="lvls()">Level Selection</button>' +
        '<button onclick="how()">How to Play</button>' +
        '<button onclick="setg()">Settings</button>' +
        '<button onclick="tsnd()">Sound: ' + (snd ? "ON" : "OFF") + '</button>' +
        '</div>'
    );

    $("bp").textContent = "Pause";
}

function lvls() {
    ov(
        '<div class="pn"><h2>SELECT LEVEL</h2>' +

        '<p>Unlocked: ' + (unlockedLevel + 1) + ' / ' + LV.length + '</p>' +

        LV.map((d, i) => {
            const locked = i > unlockedLevel;

            return '<button ' +
                (locked
                    ? 'disabled style="opacity:.45;cursor:not-allowed"'
                    : 'onclick="go(' + i + ')"') +
                '>' +
                (locked ? '🔒 ' : '🚆 ') +
                'Level ' + (i + 1) + ': ' + d.name +
                '<br><small>' +
                (locked
                    ? 'Complete the previous level to unlock'
                    : d.difficulty + ' • ' + d.n + ' trains • ' + fmt(d.time)) +
                '</small></button>';
        }).join("") +

        '<button onclick="menu()">Back</button></div>'
    );
}

function how() {
    ov(
        '<div class="pn how-panel">' +
        '<h2>HOW TO PLAY</h2>' +

        '<p>• Click a <b>junction ring</b> to switch its route. Locked while a train is near.<br>' +
        '• Click a <b>signal</b> to hold or release trains. Yellow means conflict ahead; trains slow down.<br>' +
        '• Train colour = destination: Northgate blue, Central orange, Harbour purple.<br>' +
        '• Trains meeting at a merge collide. Sequence them with signals.<br>' +
        '• Delivery +100, on time +50, efficient +25, delay −20, collision −150.<br>' +
        '• Levels 2–5: tracks close after a 5-second amber warning. Re-route in time.<br>' +
        '• Keys: Space pause, E emergency stop.</p>' +

        '<button onclick="menu()">Back</button></div>'
    );
}

function setg() {
    ov(
        '<div class="pn"><h2>SETTINGS</h2>' +

        '<p>Volume<br>' +
        '<input type="range" min="0" max="100" value="' + vol * 100 +
        '" oninput="vol=this.value/100" style="width:100%"></p>' +

        '<button onclick="tsnd(1)">Sound: ' + (snd ? "ON" : "OFF") + '</button>' +

        '<button onclick="hints=!hints;setg()">Tutorial hints: ' +
        (hints ? "ON" : "OFF") + '</button>' +

        '<button onclick="menu()">Back</button></div>'
    );
}

function tsnd(fromSettings) {
    snd = !snd;

    $("bs").textContent = "Sound " + (snd ? "ON" : "OFF");

    if (fromSettings) setg();
    else menu();
}

/* ---------------- GAME FLOW ---------------- */

function go(l) {
    if (!Number.isInteger(l) || l < 0 || l >= LV.length || l > unlockedLevel) {
        return;
    }

    build(l);
    st = "play";
    hide();

    $("bp").textContent = "Pause";
    $("bv").textContent = "Speed 1x";

    if (AC && AC.state === "suspended") AC.resume();

    beep(440, .1);
    hud();
}

$("bp").onclick = pz;

function pz() {
    if (st == "play" && !S.over) {
        S.paused = !S.paused;
        $("bp").textContent = S.paused ? "Resume" : "Pause";
    }
}

$("bs").onclick = () => {
    snd = !snd;
    $("bs").textContent = "Sound " + (snd ? "ON" : "OFF");
};

$("be").onclick = es_;

function es_() {
    if (st == "play" && !S.over) {
        S.estop = !S.estop;

        note(
            S.estop ? "EMERGENCY STOP engaged" : "Trains released",
            S.estop ? "d" : "ok"
        );

        SFX.alarm();
    }
}

$("bv").onclick = () => {
    if (st != "play" || S.over) return;

    S.gs = S.gs == 1 ? 1.5 : S.gs == 1.5 ? 2 : S.gs == 2 ? .5 : 1;
    $("bv").textContent = "Speed " + S.gs + "x";
};

$("br").onclick = () => {
    if (st == "play" || st == "end") go(S.l);
};

$("bm").onclick = menu;

addEventListener("keydown", ev => {
    if (ev.code == "Space") {
        ev.preventDefault();
        pz();
    }

    if (ev.key == "e" || ev.key == "E") es_();
});

/* ---------------- MAIN LOOP ---------------- */

let last = 0;

function loop(ts) {
    requestAnimationFrame(loop);

    const dt = Math.min(.05, (ts - last) / 1000 || 0);
    last = ts;

    visualTime += dt;

    if (st == "play" && !S.paused && !S.over) {
        const d = dt * S.gs;
        const n = Math.ceil(d / .02);

        for (let i = 0; i < n && !S.over; i++) {
            upd(d / n);
        }
    }

    draw();

    if (st == "menu") {
        menuT += dt;

        const x = (menuT * 110) % 1300 - 200;

        mt(x, 110, "#4aa3ff", 3, "X");
        mt((menuT * 80 + 500) % 1300 - 200, 450, "#b07cff", 2, "L");
        mt((menuT * 60 + 200) % 1300 - 200, 280, "#ffb020", 3, "F");
    }

    if ((hudT -= dt) < 0) {
        hudT = .15;

        if (st == "play") hud();
    }
}

/* ---------------- MENU TRAIN PREVIEW ---------------- */

function mt(x, y, col, cars, ty) {
    for (let i = cars; i >= 0; i--) {
        car(
            x - 15 - 30 * i,
            y,
            0,
            col,
            !i,
            ty,
            i,
            i == cars,
            visualTime
        );
    }
}

/* ---------------- STARTUP ---------------- */

$("lg").innerHTML = LOGO;

rs();
menu();

$("bv").textContent = "Speed 1x";

requestAnimationFrame(loop);
