
const $ = i => document.getElementById(i),
    cv = $("c"),
    cx = cv.getContext("2d"),
    W = 1000,
    H = 560;

const DC = ["#4aa3ff", "#ffb020", "#b07cff"],
    DN = ["Northgate", "Central", "Harbour"],
    DS = ["\u25B2", "\u25CF", "\u25A0"],
    TY = {
        X: { n: "Express", sp: 115, c: 3 },
        L: { n: "Local", sp: 85, c: 2 },
        F: { n: "Freight", sp: 58, c: 3 }
    };

let N, E, T, P, S, A = [], sel = null, snd = true, vol = .8,
    hints = true, best = 0, menuT = 0, st = "menu", sc = 1,
    hudT = 0, rumT = 0, alT = 0;

try {
    best = +localStorage.getItem("tn_best") || 0;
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
    "E1>J1",
    "J1>A",
    "J1>M",
    "A>T0",
    "E2>J2",
    "J2>C",
    "J2>M",
    "C>T2",
    "M>J3",
    "J3>T0",
    "J3>S1",
    "J3>T2",
    "T0>S0",
    "T2>S2"
];

const LV = [
    {
        name: "Railway Operations",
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
            [0, "Click a junction ring (J1, J2, J3) to throw its switch. The bright line shows the active route."],
            [9, "Match train colour to station: Northgate blue, Central orange, Harbour purple."],
            [20, "Click a signal to hold (red) or release (green) trains. Yellow warns of a conflict ahead."],
            [40, "Two trains meeting at a merge will collide. Hold one at its signal until the other clears."]
        ]
    },
    {
        name: "Network Under Pressure",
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
    }
];

const LOGOSRC = "logo.png";

const LOGO = '<img class="mk" alt="Train Network" src="' + LOGOSRC + '">';

/* ---------- audio ---------- */

let AC;

function beep(f, d, ty, v, f2, dl) {
    if (!snd) return;

    try {
        AC = AC || new AudioContext();

        const t = AC.currentTime + (dl || 0),
            o = AC.createOscillator(),
            g = AC.createGain();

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

/* ---------- level build ---------- */

function build(l) {
    const d = LV[l];

    N = {};
    E = {};
    T = [];
    P = [];
    A = [];
    sel = null;

    ND.forEach(a => N[a[0]] = {
        id: a[0],
        x: a[1],
        y: a[2],
        t: a[3],
        d: a[4],
        outs: [],
        sw: 0,
        sa: 0
    });

    ED.concat(d.extra).forEach(k => {
        const [a, b] = k.split(">"),
            p = N[a],
            q = N[b],
            dx = q.x - p.x,
            dy = q.y - p.y,
            len = Math.hypot(dx, dy);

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
        danger: 0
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
    A.unshift({
        m,
        k: k || "i"
    });

    A.length = Math.min(A.length, 5);
}

function shift() {
    const s = S,
        c = s.cl;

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

/* ---------- simulation ---------- */

function upd(dt) {
    const s = S,
        d = LV[s.l];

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
                    st: "Entering"
                });

                SFX.horn();
            }
        }
    }

    shift();

    for (const t of T) {
        const e = E[t.e],
            nx = nextE(N[e.b]);

        let tg = t.sp,
            sg = sigS(e);

        t.st = "Moving";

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

                if (o.e == t.e && o.s > t.s) g = o.s - t.s;
                else if (nx && o.e == nx.id) g = e.len - t.s + o.s;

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

        t.v = Math.max(
            0,
            t.v + Math.max(-150 * dt, Math.min(55 * dt, tg - t.v))
        );

        t.s += t.v * dt;

        if (t.v < 2) t.wait += dt;

        const ps = pos(t);

        if (t.v > 8 && Math.random() < dt * 9) {
            P.push({
                x: ps[0] - 8 * Math.cos(ps[2]),
                y: ps[1] - 8 * Math.sin(ps[2]),
                vx: (Math.random() - .5) * 10,
                vy: -14,
                l: 1,
                sm: 1
            });
        }

        if (t.v > 10 && t.st == "Braking" && Math.random() < dt * 25) {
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
                t.pe.length = Math.min(t.pe.length, 4);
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
            const a = pos(T[i]),
                b = pos(T[j]),
                g = Math.hypot(a[0] - b[0], a[1] - b[1]);

            if (g < 14) {
                T[i].rm = T[j].rm = 1;

                s.cr++;
                s.score -= 150;

                boom(
                    (a[0] + b[0]) / 2,
                    (a[1] + b[1]) / 2
                );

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

    if (s.cr >= d.maxC) return end(0, "Too many collisions");

    if (s.time <= 0) {
        s.time = 0;
        return end(s.dl >= d.req, s.dl >= d.req ? "" : "Time ran out");
    }

    if (s.sp.every(q => q.on) && !T.length) {
        end(s.dl >= d.req, "Not enough trains reached the right station");
    }
}

function arrive(t, n) {
    const s = S,
        p = pos(t);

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

function boom(x, y) {
    S.shake = .5;

    for (let i = 0; i < 40; i++) {
        const a = Math.random() * 6.3,
            v = 30 + Math.random() * 120;

        P.push({
            x,
            y,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v,
            l: .6 + Math.random() * .6,
            c: ["#ff7a2a", "#ffd24a", "#fff", "#ff3b3b"][i % 4]
        });
    }
}

function spark(x, y, c) {
    for (let i = 0; i < 24; i++) {
        const a = Math.random() * 6.3,
            v = 20 + Math.random() * 80;

        P.push({
            x,
            y,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v - 30,
            l: .8,
            c
        });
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

    for (let k = 1; k <= n.outs.length; k++) {
        const i = (n.sw + k) % n.outs.length;

        if (!E[n.outs[i]].closed) {
            n.sw = i;
            break;
        }
    }

    SFX.sw();
}

function end(win, why) {
    const s = S,
        d = LV[s.l];

    if (s.over) return;

    s.over = 1;
    st = "end";

    if (win) s.score += Math.floor(s.time);

    const mx = d.req * 175,
        r = s.score / mx,
        rk = r >= .85 ? "S" : r >= .65 ? "A" : r >= .4 ? "B" : "C",
        nb = s.score > best;

    if (nb) {
        best = s.score;

        try {
            localStorage.setItem("tn_best", best);
        } catch (e) { }
    }

    win ? SFX.win() : SFX.lose();

    const row = (a, b) =>
        "<div class=row><span>" + a + "</span><b>" + b + "</b></div>";

    ov(
        "<div class=pn>" +
        "<h2 style='color:" + (win ? "var(--g)" : "var(--r)") + "'>" +
        (win ? "MISSION ACCOMPLISHED" : "MISSION FAILED") +
        "</h2>" +

        (win
            ? "<div class=rank>" + rk + "</div><p>" +
            {
                S: "Excellent railway management",
                A: "Very good",
                B: "Good",
                C: "Needs improvement"
            }[rk] + "</p>"
            : "<p>" + why + "</p>") +

        row("Final score", s.score + (nb ? " (new best)" : "")) +
        row("Trains delivered", s.dl + " / " + d.n) +
        row("Collisions", s.cr) +
        row("Delayed trains", s.late) +
        (win ? row("Time remaining", fmt(s.time)) : "") +

        (win && s.l < LV.length - 1
            ? "<button onclick='go(" + (s.l + 1) + ")'>Next Level</button>"
            : "") +

        "<button onclick='go(" + s.l + ")'>" +
        (win ? "Replay Level" : "Restart Level") +
        "</button>" +

        "<button onclick='menu()'>Main Menu</button></div>"
    );
}

/* ---------- rendering ---------- */

const bg = document.createElement("canvas");

bg.width = W;
bg.height = H;

(function () {
    const g = bg.getContext("2d");

    let q = g.createLinearGradient(0, 0, 0, H);

    q.addColorStop(0, "#0e1b2e");
    q.addColorStop(1, "#0a1422");

    g.fillStyle = q;
    g.fillRect(0, 0, W, H);

    let r = 7;

    const rn = () => (r = r * 16807 % 2147483647) / 2147483647;

    for (let i = 0; i < 1400; i++) {
        g.fillStyle = "rgba(130,150,180," + rn() * .07 + ")";
        g.fillRect(rn() * W, rn() * H, 2, 2);
    }

    const seg = ED.concat("E3>M").map(k => {
        const [a, b] = k.split(">"),
            p = ND.find(n => n[0] == a),
            q = ND.find(n => n[0] == b);

        return [p[1], p[2], q[1], q[2]];
    });

    const dist = (x, y) => Math.min(
        ...seg.map(([a, b, c, d]) => {
            const l = Math.hypot(c - a, d - b),
                t = Math.max(
                    0,
                    Math.min(
                        1,
                        ((x - a) * (c - a) + (y - b) * (d - b)) / (l * l)
                    )
                );

            return Math.hypot(
                x - a - t * (c - a),
                y - b - t * (d - b)
            );
        })
    );

    for (let i = 0; i < 4; i++) {
        let x, y, n = 0;

        do {
            x = 60 + rn() * 880;
            y = 30 + rn() * 500;
        } while (dist(x, y) < 60 && n++ < 99);

        g.fillStyle = "#1a2638";
        g.fillRect(x, y, 50, 34);

        g.fillStyle = "#2a3a55";
        g.fillRect(x, y, 50, 8);

        g.fillStyle = "#ffd98a";

        for (let k = 0; k < 4; k++) {
            g.fillRect(x + 6 + k * 11, y + 16, 6, 8);
        }
    }

    for (let i = 0; i < 55; i++) {
        let x = rn() * W,
            y = rn() * H;

        if (dist(x, y) < 42) continue;

        g.fillStyle = "rgba(0,0,0,.35)";
        g.beginPath();
        g.arc(x + 3, y + 4, 9, 0, 7);
        g.fill();

        g.fillStyle = "#17402c";
        g.beginPath();
        g.arc(x, y, 9, 0, 7);
        g.fill();

        g.fillStyle = "#22603f";
        g.beginPath();
        g.arc(x - 2, y - 2, 5, 0, 7);
        g.fill();
    }

    q = g.createRadialGradient(W / 2, H / 2, 250, W / 2, H / 2, 650);

    q.addColorStop(0, "rgba(0,0,0,0)");
    q.addColorStop(1, "rgba(0,0,0,.55)");

    g.fillStyle = q;
    g.fillRect(0, 0, W, H);
})();

function rr(x, y, w, h, r) {
    cx.beginPath();

    cx.roundRect
        ? cx.roundRect(x, y, w, h, r)
        : cx.rect(x, y, w, h);
}

function path(e) {
    cx.beginPath();
    cx.moveTo(e.x1, e.y1);
    cx.lineTo(e.x2, e.y2);
}

function train(x, y, a, col, cars, lit, brk) {
    cx.save();

    cx.translate(x, y);
    cx.rotate(a);

    if (lit) {
        const g = cx.createLinearGradient(0, 0, 80, 0);

        g.addColorStop(0, "rgba(255,240,180," + (.3 + .05 * Math.sin(Date.now() / 150)) + ")");
        g.addColorStop(1, "rgba(255,240,180,0)");

        cx.fillStyle = g;
        cx.beginPath();
        cx.moveTo(0, -3);
        cx.lineTo(80, -20);
        cx.lineTo(80, 20);
        cx.lineTo(0, 3);
        cx.fill();
    }

    for (let i = 0; i <= cars; i++) {
        const x0 = -(i + 1) * 30 + 2;

        cx.fillStyle = "rgba(0,0,0,.4)";
        rr(x0 + 2, -4.5, 28, 13, 3);
        cx.fill();

        cx.fillStyle = i ? "#46536b" : col;
        rr(x0, -6.5, 28, 13, 3);
        cx.fill();

        cx.strokeStyle = "#0006";
        cx.lineWidth = 1;
        cx.stroke();

        cx.fillStyle = i ? col : "rgba(255,255,255,.28)";
        cx.fillRect(x0 + 3, -1.2, 22, 2.4);

        cx.fillStyle = "#cfe6ff";

        if (i) {
            for (let k = 0; k < 4; k++) {
                cx.fillRect(x0 + 4 + k * 6, -5, 4, 2.4);
                cx.fillRect(x0 + 4 + k * 6, 2.6, 4, 2.4);
            }
        } else {
            cx.fillStyle = "#0b1424";
            cx.fillRect(x0 + 20, -5, 6, 10);

            cx.fillStyle = "#fff7c8";
            cx.fillRect(x0 + 27, -5, 1.6, 2);
            cx.fillRect(x0 + 27, 3, 1.6, 2);
        }

        if (brk && Math.random() < .5) {
            cx.fillStyle = "#ffb84a";

            cx.fillRect(
                x0 + Math.random() * 26,
                Math.random() < .5 ? -7 : 6,
                1.6,
                1.6
            );
        }
    }

    cx.restore();
}

function at(t, d) {
    const l = [t.e].concat(t.pe);

    let i = 0,
        s = t.s - d,
        e = E[l[0]];

    while (s < 0 && i + 1 < l.length) {
        e = E[l[++i]];
        s += e.len;
    }

    return [
        e.x1 + e.ux * s,
        e.y1 + e.uy * s
    ];
}

function car(x, y, a, col, lo, ty, i, last) {
    cx.save();

    cx.translate(x, y);
    cx.rotate(a);

    cx.fillStyle = "rgba(0,0,0,.45)";
    rr(-12, -3, 30, 14, 4);
    cx.fill();

    cx.fillStyle = "#1a1f2a";
    cx.fillRect(-17, -1, 4, 2);

    const F = ty == "F";

    cx.beginPath();

    if (lo) {
        cx.moveTo(-14, -6.5);
        cx.lineTo(7, -6.5);
        cx.quadraticCurveTo(19, -6, 22, 0);
        cx.quadraticCurveTo(19, 6, 7, 6.5);
        cx.lineTo(-14, 6.5);
        cx.closePath();
    } else {
        rr(-14, -6.5, 28, 13, 2);
    }

    cx.fillStyle = col;
    cx.fill();

    cx.strokeStyle = "#0009";
    cx.lineWidth = 1;
    cx.stroke();

    cx.save();
    cx.clip();

    let g = cx.createLinearGradient(0, -6.5, 0, 6.5);

    g.addColorStop(0, "rgba(255,255,255,.45)");
    g.addColorStop(.45, "rgba(255,255,255,0)");
    g.addColorStop(1, "rgba(0,0,0,.4)");

    cx.fillStyle = g;
    cx.fillRect(-16, -7, 42, 14);

    if (!lo) {
        cx.fillStyle = "rgba(0,0,0,.16)";
        cx.fillRect(-16, -7, 42, 14);
    }

    cx.fillStyle = "rgba(255,255,255,.85)";
    cx.fillRect(-16, -6.5, 42, 1.8);
    cx.fillRect(-16, 4.7, 42, 1.8);

    if (F && !lo) {
        cx.strokeStyle = "rgba(0,0,0,.35)";
        cx.lineWidth = .8;
        cx.beginPath();

        for (let k = 0; k < 7; k++) {
            cx.moveTo(-12 + k * 4, -5);
            cx.lineTo(-12 + k * 4, 5);
        }

        cx.stroke();

    } else {
        cx.fillStyle = "rgba(55,66,88,.6)";
        cx.fillRect(-12, -2.2, 22, 4.4);

        cx.fillStyle = "#9aa6b8";
        cx.fillRect(-9, -1.6, 5, 3.2);
        cx.fillRect(1, -1.6, 5, 3.2);

        cx.fillStyle = "#1d3a5c";

        for (let k = 0; k < (lo ? 3 : 6); k++) {
            cx.fillRect(-12 + k * 4.2, -4.7, 3, 1.7);
            cx.fillRect(-12 + k * 4.2, 3, 3, 1.7);
        }

        if (i == 1 || (F && lo)) {
            cx.strokeStyle = "#15181f";
            cx.lineWidth = .9;
            cx.beginPath();
            cx.moveTo(-4, -3.2);
            cx.lineTo(2, 0);
            cx.lineTo(-4, 3.2);
            cx.stroke();
        }
    }

    if (lo) {
        cx.fillStyle = "#0e2036";
        cx.beginPath();
        cx.moveTo(8, -4.6);
        cx.lineTo(15, -3);
        cx.lineTo(15, 3);
        cx.lineTo(8, 4.6);
        cx.closePath();
        cx.fill();

        cx.fillStyle = "rgba(140,190,255,.35)";
        cx.fillRect(10, -3.6, 3, 1.2);
    }

    cx.restore();

    cx.fillStyle = "#0c0f14";

    [-9, 9].forEach(w => {
        cx.fillRect(w - 3.2, -7.7, 6.4, 1.7);
        cx.fillRect(w - 3.2, 6, 6.4, 1.7);
    });

    if (lo) {
        cx.shadowColor = "#fff2b0";
        cx.shadowBlur = 8;
        cx.fillStyle = "#fff7c8";

        [-2.3, 2.3].forEach(o => {
            cx.beginPath();
            cx.arc(20, o, 1.4, 0, 7);
            cx.fill();
        });

        cx.shadowBlur = 0;
    }

    if (last) {
        cx.fillStyle = "#ff3b3b";
        cx.fillRect(-15, -4, 1.4, 2);
        cx.fillRect(-15, 2, 1.4, 2);
    }

    cx.restore();
}

function mt(x, y, col, n, ty) {
    for (let i = n; i >= 0; i--) {
        car(x - 15 - 30 * i, y, 0, col, !i, ty, i, i == n);
    }
}

function station(n) {
    const c = DC[n.d],
        x = n.x,
        y = n.y,
        t = Date.now() / 1000;

    const gl = cx.createRadialGradient(x - 30, y - 20, 10, x - 30, y - 20, 115);

    gl.addColorStop(0, c + "38");
    gl.addColorStop(1, c + "00");

    cx.fillStyle = gl;
    cx.fillRect(x - 150, y - 100, 230, 150);

    cx.fillStyle = "#1b2640";
    rr(x - 100, y - 74, 134, 34, 4);
    cx.fill();

    cx.fillStyle = c + "55";
    cx.fill();

    cx.strokeStyle = "#0008";
    cx.lineWidth = 1;
    cx.stroke();

    cx.fillStyle = c;
    cx.fillRect(x - 100, y - 74, 134, 6);

    cx.fillStyle = "#ffd98a";

    for (let k = 0; k < 6; k++) {
        cx.fillRect(x - 90 + k * 20, y - 62, 10, 9);
    }

    cx.fillStyle = c;
    rr(x - 70, y - 93, 96, 17, 4);
    cx.fill();

    cx.fillStyle = "#07101f";
    cx.font = "bold 11px Rajdhani,sans-serif";
    cx.fillText(DS[n.d] + " " + DN[n.d].toUpperCase(), x - 64, y - 80);

    let g = cx.createLinearGradient(0, y - 30, 0, y - 12);

    g.addColorStop(0, "#9aa5b8");
    g.addColorStop(1, "#6b768b");

    cx.fillStyle = g;
    cx.fillRect(x - 104, y - 30, 142, 18);

    cx.strokeStyle = "rgba(0,0,0,.18)";
    cx.lineWidth = 1;
    cx.beginPath();

    for (let k = 0; k < 12; k++) {
        cx.moveTo(x - 104 + k * 12, y - 30);
        cx.lineTo(x - 104 + k * 12, y - 12);
    }

    cx.stroke();

    cx.fillStyle = "#ffcc33";
    cx.fillRect(x - 104, y - 14, 142, 2);

    cx.fillStyle = "#0b1424";
    cx.font = "bold 8px sans-serif";
    cx.fillText("PLATFORM " + (n.d + 1), x - 98, y - 18);

    for (let k = 0; k < 7; k++) {
        cx.fillStyle = ["#e8b4a0", "#9fc3e8", "#f2d36b", "#c9a3e8"][k % 4];

        cx.beginPath();
        cx.arc(
            x - 30 + ((k * 29 + n.d * 17) % 64),
            y - 23 + Math.sin(t * 2 + k) * .7,
            2.2,
            0,
            7
        );
        cx.fill();
    }

    cx.fillStyle = c + "d0";
    rr(x - 100, y - 36, 134, 15, 3);
    cx.fill();

    cx.fillStyle = "#fff";
    cx.fillRect(x - 100, y - 22, 134, 2);

    cx.fillStyle = "#aab5c8";

    for (let k = 0; k < 5; k++) {
        cx.fillRect(x - 96 + k * 30, y - 21, 2, 8);
    }

    for (let k = 0; k < 2; k++) {
        const lx = x - 70 + k * 70,
            r = cx.createRadialGradient(lx, y - 26, 1, lx, y - 26, 16);

        r.addColorStop(0, "rgba(255,230,160,.5)");
        r.addColorStop(1, "rgba(255,230,160,0)");

        cx.fillStyle = r;
        cx.fillRect(lx - 16, y - 42, 32, 32);

        cx.fillStyle = "#fff3c0";
        cx.beginPath();
        cx.arc(lx, y - 26, 2, 0, 7);
        cx.fill();
    }

    cx.fillStyle = "#c0392b";
    cx.fillRect(x + 6, y - 9, 6, 18);

    cx.fillStyle = "#fff";
    cx.fillRect(x + 6, y - 5, 6, 2);
    cx.fillRect(x + 6, y + 3, 6, 2);

    cx.fillStyle = "rgba(255,176,32," + (.5 + .5 * Math.sin(t * 5)) + ")";
    cx.beginPath();
    cx.arc(x + 9, y - 13, 2.6, 0, 7);
    cx.fill();
}

function trainT(t, col, n) {
    const h = at(t, 0),
        f = at(t, 5),
        r = at(t, 25),
        a = Math.atan2(f[1] - r[1], f[0] - r[0]);

    cx.save();

    cx.translate(h[0], h[1]);
    cx.rotate(a);

    const g = cx.createLinearGradient(0, 0, 85, 0);

    g.addColorStop(0, "rgba(255,240,180," + (.32 + .05 * Math.sin(Date.now() / 150)) + ")");
    g.addColorStop(1, "rgba(255,240,180,0)");

    cx.fillStyle = g;
    cx.beginPath();
    cx.moveTo(0, -3);
    cx.lineTo(85, -22);
    cx.lineTo(85, 22);
    cx.lineTo(0, 3);
    cx.fill();

    cx.restore();

    for (let i = n; i >= 0; i--) {
        const p = at(t, 30 * i + 5),
            q = at(t, 30 * i + 25);

        car(
            (p[0] + q[0]) / 2,
            (p[1] + q[1]) / 2,
            Math.atan2(p[1] - q[1], p[0] - q[0]),
            col,
            !i,
            t.ty,
            i,
            i == n
        );
    }
}

function draw() {
    cx.setTransform(sc, 0, 0, sc, 0, 0);

    if (S && S.shake > 0) {
        S.shake -= .016;

        cx.translate(
            (Math.random() - .5) * 10 * S.shake,
            (Math.random() - .5) * 10 * S.shake
        );
    }

    cx.drawImage(bg, 0, 0);

    if (!E) return;

    const es = Object.values(E),
        now = Date.now();

    cx.lineCap = "round";

    es.forEach(e => {
        path(e);
        cx.strokeStyle = "#262e3b";
        cx.lineWidth = 17;
        cx.stroke();
    });

    cx.lineCap = "butt";

    es.forEach(e => {
        path(e);
        cx.strokeStyle = "#6b5a48";
        cx.lineWidth = 12;
        cx.setLineDash([3, 6]);
        cx.stroke();
    });

    cx.setLineDash([]);
    cx.lineCap = "round";

    es.forEach(e => {
        [-3.6, 3.6].forEach(o => {
            cx.beginPath();

            cx.moveTo(
                e.x1 - e.uy * o,
                e.y1 + e.ux * o
            );

            cx.lineTo(
                e.x2 - e.uy * o,
                e.y2 + e.ux * o
            );

            cx.strokeStyle = "#a9b4c6";
            cx.lineWidth = 1.8;
            cx.stroke();
        });
    });

    Object.values(N).forEach(n => {
        if (n.t == "j") {
            const e = nextE(n);

            cx.beginPath();
            cx.moveTo(n.x, n.y);
            cx.lineTo(n.x + e.ux * 80, n.y + e.uy * 80);

            cx.strokeStyle = "rgba(74,163,255,.6)";
            cx.lineWidth = 3;
            cx.stroke();

            n.sa += (n.sw - n.sa) * .2;

            const i = Math.floor(n.sa),
                f = n.sa - i,
                a = E[n.outs[i]],
                b = E[n.outs[Math.min(i + 1, n.outs.length - 1)]],
                ux = a.ux + (b.ux - a.ux) * f,
                uy = a.uy + (b.uy - a.uy) * f;

            cx.beginPath();
            cx.arc(n.x, n.y, 13, 0, 7);

            cx.strokeStyle = "rgba(74,163,255," + (.6 + .3 * Math.sin(now / 300)) + ")";
            cx.lineWidth = 2;
            cx.stroke();

            cx.beginPath();
            cx.moveTo(n.x, n.y);
            cx.lineTo(n.x + ux * 24, n.y + uy * 24);

            cx.strokeStyle = "#fff";
            cx.lineWidth = 3;
            cx.stroke();

            cx.fillStyle = "#9fb8e0";
            cx.font = "10px sans-serif";
            cx.fillText(n.id, n.x - 9, n.y - 19);

        } else if (n.t == "e") {
            cx.fillStyle = "#8fa3c4";
            cx.font = "bold 10px sans-serif";
            cx.fillText("ENTRY " + n.id, n.x - 4, n.y - 18);

        } else if (n.t == "s") {
            station(n);
        }
    });

    es.forEach(e => {
        const mx = (e.x1 + e.x2) / 2,
            my = (e.y1 + e.y2) / 2;

        if (e.closed) {
            path(e);

            cx.strokeStyle = "rgba(255,69,69,.85)";
            cx.lineWidth = 9;
            cx.setLineDash([8, 8]);
            cx.stroke();
            cx.setLineDash([]);

            cx.fillStyle = "#fff";
            cx.font = "bold 18px sans-serif";
            cx.fillText("\u2715", mx - 6, my + 6);
        }

        if (S.cl.warn == e.id) {
            path(e);

            cx.strokeStyle = "rgba(255,176,32," + (.4 + .4 * Math.sin(now / 120)) + ")";
            cx.lineWidth = 8;
            cx.setLineDash([6, 8]);
            cx.stroke();
            cx.setLineDash([]);
        }

        if (e.sig) {
            const s = sigS(e),
                p = sp(e);

            cx.strokeStyle = "#556";
            cx.lineWidth = 2;
            cx.beginPath();

            cx.moveTo(
                e.x2 - e.ux * 40,
                e.y2 - e.uy * 40
            );

            cx.lineTo(p[0], p[1]);
            cx.stroke();

            cx.fillStyle = "#0b0f18";
            rr(p[0] - 6, p[1] - 14, 12, 28, 3);
            cx.fill();

            cx.strokeStyle = "#3a4660";
            cx.stroke();

            [["R", "#ff4545"], ["Y", "#ffb020"], ["G", "#2fd06b"]].forEach(
                ([k, c], i) => {
                    const on = s == k || (s == "R" && k == "R");

                    cx.fillStyle = on ? c : "#2a2f3a";
                    cx.shadowColor = c;
                    cx.shadowBlur = on ? 12 : 0;

                    cx.beginPath();
                    cx.arc(p[0], p[1] - 8 + i * 8, 3, 0, 7);
                    cx.fill();

                    cx.shadowBlur = 0;
                }
            );
        }
    });

    T.forEach(t => {
        const p = pos(t),
            y = TY[t.ty],
            c = DC[t.de];

        trainT(t, c, y.c);

        cx.fillStyle = "#fff";
        cx.font = "bold 9px sans-serif";
        cx.fillText(DS[t.de] + " " + t.id, p[0] - 16, p[1] - 11);

        if (t == sel) {
            cx.beginPath();
            cx.arc(p[0], p[1], 20, 0, 7);

            cx.strokeStyle = "#fff";
            cx.lineWidth = 1.5;
            cx.setLineDash([4, 4]);
            cx.stroke();
            cx.setLineDash([]);
        }

        if (S.danger && t.v > 0) { }
    });

    if (S.danger) {
        cx.fillStyle = "rgba(255,50,50," + (.05 + .05 * Math.sin(now / 90)) + ")";
        cx.fillRect(0, 0, W, H);
    }

    for (let i = 0; i < 3; i++) {
        const x = ((now / 40 + i * 420) % 1400) - 200;

        cx.fillStyle = "rgba(0,10,30,.14)";
        cx.beginPath();
        cx.ellipse(x, 120 + i * 170, 150, 50, .3, 0, 7);
        cx.fill();
    }

    P.forEach(p => {
        if (p.tx) {
            cx.globalAlpha = Math.min(1, p.l);
            cx.fillStyle = "#ffd24a";
            cx.font = "bold 18px Orbitron,sans-serif";
            cx.fillText(p.tx, p.x, p.y);

        } else if (p.sm) {
            cx.globalAlpha = Math.max(0, p.l) * .3;
            cx.fillStyle = "#cfd6e2";

            cx.beginPath();
            cx.arc(p.x, p.y, 3 + (1 - p.l) * 7, 0, 7);
            cx.fill();

        } else {
            cx.globalAlpha = Math.max(0, p.l);
            cx.fillStyle = p.c;
            cx.fillRect(p.x, p.y, 3, 3);
        }
    });

    cx.globalAlpha = 1;

    if (S.paused) {
        cx.fillStyle = "#000a";
        cx.fillRect(0, 0, W, H);

        cx.fillStyle = "#fff";
        cx.font = "bold 48px sans-serif";
        cx.fillText("PAUSED", 400, 290);
    }
}

const sp = e => [
    e.x2 - e.ux * 40 - e.uy * 18,
    e.y2 - e.uy * 40 + e.ux * 18
];

/* ---------- UI ---------- */

const fmt = s =>
    Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

function ov(h) {
    $("ov").innerHTML = h;
    $("ov").className = "show";
}

function hide() {
    $("ov").className = "";
}

function hud() {
    const s = S,
        d = LV[s.l];

    $("hl").textContent = "Level " + (s.l + 1) + ": " + d.name;
    $("hs").textContent = s.score;
    $("ht").textContent = fmt(s.time);
    $("ht").style.color = s.time < 20 ? "var(--r)" : "";
    $("hd").textContent = s.dl + "/" + d.req;
    $("hc").textContent = s.cr + "/" + d.maxC;

    const pc = Math.round((s.dl + s.wr + s.cr * 2) / d.n * 100);

    $("obj").innerHTML =
        "<div class=row><span>Deliver " + d.req + " of " + d.n + " trains</span><b class=" +
        (s.dl >= d.req ? "ok" : "") + ">" + s.dl + "</b></div>" +

        "<div class=row><span>Under " + d.maxC + " collisions</span><b>" + s.cr + "</b></div>" +

        "<div class=row><span>Delayed / best</span><b>" + s.late + " / " + best + "</b></div>" +

        "<div class=bar><i style='width:" + Math.min(100, pc) + "%'></i></div>" +

        "<small style='color:var(--mu)'>Level completion " + Math.min(100, pc) + "%</small>";

    $("inc").innerHTML = s.sp.filter(q => !q.on).slice(0, 4).map(q =>
        "<div class=row><span><i class=chip style='background:" + DC[q.de] + "'></i>" +
        q.id + " " + TY[q.ty].n + "</span><span>" +
        q.en + " \u2192 " + DN[q.de] + " (" +
        Math.max(0, Math.ceil(q.t - s.el)) + "s)</span></div>"
    ).join("") || "<div class=row>All trains dispatched</div>";

    $("net").innerHTML =
        "<div class=row><span>Active trains</span><b>" + T.length + "</b></div>" +

        Object.values(N).filter(n => n.t == "j").map(n =>
            "<div class=row><span>Switch " + n.id + "</span><b>\u2192 " + nextE(n).b + "</b></div>"
        ).join("") +

        "<div class=row><span>Network</span><b class=" +
        (s.danger ? "d" : s.estop ? "w" : "ok") + ">" +
        (s.danger ? "COLLISION RISK" : s.estop ? "E-STOP" : "Normal") +
        "</b></div>";

    $("al").innerHTML = A.map(a =>
        "<div class=" + ({ w: "w", d: "d", ok: "ok" }[a.k] || "") + ">" +
        a.m + "</div>"
    ).join("");

    let h = "";

    if (hints) {
        for (const q of d.hn) {
            if (s.el >= q[0]) h = q[1];
        }
    }

    $("hint").style.display = hints ? "flex" : "none";

    $("hint").innerHTML =
        "<b>TIP</b><span>" +
        (h || "Keep every train moving and clear of conflicts.") +
        "</span>";

    const t = sel && T.includes(sel) ? sel : null;

    if (!t) {
        $("ti").innerHTML =
            "<span style='color:var(--mu)'>Click a train to inspect it. Click junctions to switch, signals to hold or release.</span>";

        return;
    }

    let e = E[t.e],
        dist = e.len - t.s,
        n = N[e.b],
        ok = 0;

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
        "<b><i class=chip style='background:" + DC[t.de] + "'></i>" +
        t.id + " " + TY[t.ty].n + "</b> \u2192 " +
        DN[t.de] + " &nbsp; " +
        Math.round(t.v * 1.4) + " km/h &nbsp; " +
        t.st + " &nbsp; ETA " +
        Math.ceil(dist / Math.max(t.sp * .8, 20)) +
        "s &nbsp; Route: <b class=" + (ok ? "ok" : "d") + ">" +
        (ok ? "correct" : "wrong destination") +
        "</b> &nbsp; Due " + fmt(Math.max(0, t.dl - S.el));
}

function rs() {
    const bx = $("cv"),
        d = window.devicePixelRatio || 1,
        w = innerWidth > 800
            ? Math.max(300, Math.min(bx.clientWidth, (bx.clientHeight - 2) * W / H))
            : bx.clientWidth;

    cv.style.width = w + "px";
    cv.style.height = w * H / W + "px";

    cv.width = w * d;
    cv.height = w * H / W * d;

    sc = w * d / W;
}

addEventListener("resize", rs);

cv.addEventListener("pointerdown", ev => {
    if (st != "play" || S.paused) return;

    const r = cv.getBoundingClientRect(),
        x = (ev.clientX - r.left) * W / r.width,
        y = (ev.clientY - r.top) * H / r.height;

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
                    "Signal " + e.id.replace(">", "\u2192") +
                    (e.hold ? " set RED" : " released"),
                    "i"
                );

                return;
            }
        }
    }

    let b = null,
        bd = 26;

    for (const t of T) {
        const p = pos(t),
            d = Math.hypot(p[0] - x, p[1] - y);

        if (d < bd) {
            bd = d;
            b = t;
        }
    }

    sel = b;
});

/* ---------- screens and flow ---------- */

function menu() {
    st = "menu";
    build(0);

    ov(
        "<div class=pn>" +
        LOGO +
        "<h1>TRAIN NETWORK</h1>" +
        "<div class=sub>MASTER THE TRACKS. PREVENT THE CHAOS.</div>" +
        "<button onclick='go(0)'>Play Game</button>" +
        "<button onclick='lvls()'>Level Selection</button>" +
        "<button onclick='how()'>How to Play</button>" +
        "<button onclick='setg()'>Settings</button>" +
        "<button onclick='tsnd()'>Sound: " + (snd ? "ON" : "OFF") + "</button>" +
        "</div>"
    );
}

function lvls() {
    ov(
        "<div class=pn><h2>SELECT LEVEL</h2>" +

        LV.map((d, i) =>
            "<button onclick='go(" + i + ")'>Level " +
            (i + 1) + ": " + d.name +
            "<br><small>" + (i ? "Very Hard" : "Hard") +
            " \u2022 " + d.n + " trains \u2022 " +
            fmt(d.time) + "</small></button>"
        ).join("") +

        "<button onclick='menu()'>Back</button></div>"
    );
}

function how() {
    ov(
        "<div class=pn style='text-align:left'>" +
        "<h2>HOW TO PLAY</h2>" +

        "<p>\u2022 Click a <b>junction ring</b> to switch its route. Locked while a train is near.<br>" +
        "\u2022 Click a <b>signal</b> to hold (red) or release trains. Yellow means conflict ahead; trains slow down.<br>" +
        "\u2022 Train colour = destination: Northgate blue, Central orange, Harbour purple.<br>" +
        "\u2022 Trains meeting at a merge collide. Sequence them with signals.<br>" +
        "\u2022 Delivery +100, on time +50, efficient +25, delay \u221220, collision \u2212150.<br>" +
        "\u2022 Level 2: tracks close after a 5-second amber warning. Re-route in time.<br>" +
        "\u2022 Keys: Space pause, E emergency stop.</p>" +

        "<button onclick='menu()'>Back</button></div>"
    );
}

function setg() {
    ov(
        "<div class=pn><h2>SETTINGS</h2>" +

        "<p>Volume<br>" +
        "<input type=range min=0 max=100 value=" + vol * 100 +
        " oninput='vol=this.value/100' style='width:100%'></p>" +

        "<button onclick='tsnd(1)'>Sound: " + (snd ? "ON" : "OFF") + "</button>" +

        "<button onclick='hints=!hints;setg()'>Tutorial hints: " +
        (hints ? "ON" : "OFF") + "</button>" +

        "<button onclick='menu()'>Back</button></div>"
    );
}

function tsnd(f) {
    snd = !snd;

    $("bs").textContent = "Sound " + (snd ? "ON" : "OFF");

    if (f) setg();
    else menu();
}

function go(l) {
    build(l);
    st = "play";
    hide();

    $("bp").textContent = "Pause";
    $("bv").textContent = "Speed 1x";

    beep(440, .1);
}

$("bp").onclick = pz;

function pz() {
    if (st == "play") {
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
    if (st == "play") {
        S.estop = !S.estop;

        note(
            S.estop ? "EMERGENCY STOP engaged" : "Trains released",
            S.estop ? "d" : "ok"
        );

        SFX.alarm();
    }
}

$("bv").onclick = () => {
    if (st != "play") return;

    S.gs = S.gs == 1 ? 1.5 : S.gs == 1.5 ? 2 : S.gs == 2 ? .5 : 1;

    $("bv").textContent = "Speed " + S.gs + "x";
};

$("br").onclick = () => {
    if (st == "play" || st == "end") go(S.l);
};

$("bm").onclick = menu;

addEventListener("keydown", e => {
    if (e.code == "Space") {
        e.preventDefault();
        pz();
    }

    if (e.key == "e" || e.key == "E") es_();
});

let last = 0;

function loop(ts) {
    requestAnimationFrame(loop);

    const dt = Math.min(.05, (ts - last) / 1000 || 0);

    last = ts;

    if (st == "play" && !S.paused && !S.over) {
        const d = dt * S.gs,
            n = Math.ceil(d / .02);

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
        hud();
    }
}

cv.addEventListener("pointermove", ev => {
    if (st != "play") return;

    const r = cv.getBoundingClientRect(),
        x = (ev.clientX - r.left) * W / r.width,
        y = (ev.clientY - r.top) * H / r.height;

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

$("lg").innerHTML = LOGO;

rs();
menu();

$("bv").textContent = "Speed 1x";

requestAnimationFrame(loop);
