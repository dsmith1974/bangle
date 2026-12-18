// Big Clock for Bangle.js 2.
// Screen 1: 24-hour time as four huge digits, hours above minutes.
// Screen 2: day name (e.g. THU) over month-day (e.g. 12-17).
// Screen 3: battery gauge with a lightning bolt, over the percentage (e.g. 74%).
// Swipe left or right to change screen; it stays on the screen you left it on.
// The clock takes the button over: a quick press only wakes the watch (light on),
// hold half a second to feel the screen in Morse code (any press stops it),
// hold 3 seconds for the app list. The widget bar is hidden.
// Font: Atkinson Hyperlegible Next ExtraBold.
{
  const S = require("Storage");
  const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const p2 = n => ("0" + n).substr(-2);
  // n-th image from a file of equal-sized Espruino images
  const img = (file, n) => {
    const hd = S.read(file, 0, 2);
    const size = 3 + Math.ceil(hd.charCodeAt(0) * hd.charCodeAt(1) / 8);
    return S.read(file, n * size, size);
  };
  const cfg = S.readJSON("bigclock.json", 1) || {};
  let page = cfg.page | 0, timer;

  // ---- screens: each draws itself, and says what to buzz and when to redraw
  const clockPage = function(d) {
    const t = p2(d.getHours()) + p2(d.getMinutes());
    for (let i = 0; i < 4; i++)
      g.drawImage(img("bigclock.img", +t[i]), (i % 2) * 88 + 1, (i >> 1) * 88 + 2);
    return { morse: t.substr(0, 2) + " " + t.substr(2),
             wait: 60000 - (d.getTime() % 60000) };
  };

  const datePage = function(d) {
    const md = p2(d.getMonth() + 1) + "-" + p2(d.getDate());
    g.drawImage(img("bigclock.days.img", d.getDay()), 2, 2);
    const dash = S.read("bigclock.dash.img");
    const dw = img("bigclock.date.img", 0).charCodeAt(0), dh = dash.charCodeAt(1);
    let x = (176 - 4 * dw - dash.charCodeAt(0)) >> 1;
    const y = 88 + ((88 - dh) >> 1);
    for (let c of md) {
      const im = c == "-" ? dash : img("bigclock.date.img", +c);
      g.drawImage(im, x, y);
      x += im.charCodeAt(0);
    }
    const tomorrow = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    return { morse: DAYS[d.getDay()] + " " + md.replace("-", " "),
             wait: Math.min(tomorrow - d, 3600000) };
  };

  // draw a string of date-digit images ('-' and '%' too), centred, top at y
  const drawDigits = function(str, y) {
    const ims = str.split("").map(c => c == "-" ? S.read("bigclock.dash.img") :
                  c == "%" ? S.read("bigclock.pct.img") : img("bigclock.date.img", +c));
    let x = (176 - ims.reduce((a, im) => a + im.charCodeAt(0), 0)) >> 1;
    ims.forEach(im => { g.drawImage(im, x, y); x += im.charCodeAt(0); });
  };

  const batteryPage = function(d) {
    const pct = E.getBattery();
    // body 4..158 x 8..82, terminal nub on the right
    g.fillRect(4, 8, 158, 82).clearRect(10, 14, 152, 76);
    g.fillRect(158, 30, 170, 60);
    const fill = Math.round(138 * pct / 100);
    if (fill > 0) g.fillRect(12, 16, 12 + fill, 74);
    // lightning bolt: background-coloured with a foreground outline,
    // so it shows on both the full and the empty part of the gauge
    const bolt = [94,18, 62,50, 82,50, 72,72, 106,40, 86,40, 98,18];
    g.setColor(g.theme.bg).fillPoly(bolt).setColor(g.theme.fg).drawPoly(bolt, true);
    drawDigits(pct + "%", 88 + ((88 - 59) >> 1));
    return { morse: "" + pct, wait: 60000 };
  };

  const PAGES = [clockPage, datePage, batteryPage];
  let shown;

  const draw = function() {
    if (timer) clearTimeout(timer);
    g.reset().clear();
    shown = PAGES[page](new Date());
    timer = setTimeout(function() { timer = undefined; draw(); }, shown.wait);
  };

  // ---- Morse code on the vibration motor. 12 wpm elements, extra space between
  // letters and words (Farnsworth) so each character is easy to feel.
  const CODE = {
    "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-",
    "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
    A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.",
    H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.",
    O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-",
    V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--.."
  };
  const DIT = 100, DAH = 3 * DIT, GAP = DIT, LETTER = 5 * DIT, WORD = 12 * DIT;
  let morseTimer;

  const stopMorse = function() {
    if (morseTimer) clearTimeout(morseTimer);
    morseTimer = undefined;
    Bangle.buzz(0);
  };

  const playMorse = function(text) {
    const steps = [];                         // [buzz ms, silence ms after]
    text.split(" ").forEach((word, wi, words) => {
      word.split("").forEach((ch, ci) => {
        const els = (CODE[ch] || "").split("");
        els.forEach((e, ei) => {
          const last = ei == els.length - 1;
          steps.push([e == "." ? DIT : DAH,
            !last ? GAP : ci < word.length - 1 ? LETTER : wi < words.length - 1 ? WORD : 0]);
        });
      });
    });
    let i = 0;
    const next = function() {
      if (i >= steps.length) { morseTimer = undefined; return; }
      const s = steps[i++];
      Bangle.buzz(s[0], 1);
      morseTimer = setTimeout(next, s[0] + s[1]);
    };
    next();
  };

  // ---- button (taken over from the firmware's own handling)
  const HOLD = 500, LONG = 3000;              // ms: Morse, app list
  let holdTimer, longTimer;
  const morseNow = function() { stopMorse(); if (shown) playMorse(shown.morse); };
  const clearTimers = function() {
    if (holdTimer) clearTimeout(holdTimer);
    if (longTimer) clearTimeout(longTimer);
    holdTimer = longTimer = undefined;
  };
  const onBtn = function(e) {
    clearTimers();
    if (!e.state) return;                     // released: nothing more to do
    if (morseTimer) { stopMorse(); return; }  // a press during Morse just stops it
    holdTimer = setTimeout(function() { holdTimer = undefined; morseNow(); }, HOLD);
    longTimer = setTimeout(function() { longTimer = undefined; stopMorse(); Bangle.showLauncher(); }, LONG);
  };
  global.bigclockMorse = morseNow;            // lets the computer trigger it for testing

  // ---- no widget bar: stop any loaded widgets drawing, and redraw over them on wake
  const hideWidgets = function() {
    if (global.WIDGETS) for (let k in WIDGETS) { WIDGETS[k].draw = function() {}; WIDGETS[k].width = 0; }
    Bangle.drawWidgets = function() {};
  };
  const onLock = function(locked) {
    if (!locked) { hideWidgets(); setTimeout(draw, 50); }
  };

  const onSwipe = function(lr) {
    if (!lr) return;                          // ignore up/down
    stopMorse();
    page = (page + PAGES.length - lr) % PAGES.length;
    cfg.page = page;
    S.writeJSON("bigclock.json", cfg);        // remember it, even after the app list
    draw();
  };

  const onCharging = function() { if (page == 2) draw(); };
  Bangle.on("charging", onCharging);
  Bangle.on("swipe", onSwipe);
  Bangle.on("lock", onLock);
  Bangle.setUI({
    mode: "custom",
    clock: 1,                                 // still counts as the clock face
    remove: function() {
      if (timer) clearTimeout(timer);
      timer = undefined;
      clearTimers();
      stopMorse();
      clearWatch(btnWatch);
      delete global.bigclockMorse;
      Bangle.setOptions({ btnLoadTimeout: 1500 });
      Bangle.removeListener("swipe", onSwipe);
      Bangle.removeListener("lock", onLock);
      Bangle.removeListener("charging", onCharging);
    }
  });
  // Take the button: remove every other watch on it (setUI's and the firmware's),
  // and stop a long hold reloading the clock.
  const btnWatch = setWatch(onBtn, BTN1, { repeat: true, edge: "both", debounce: 25 });
  const WS = global["\xff"].watches;
  for (let id in WS)
    if (WS[id] && ("" + WS[id].pin) == ("" + BTN1) && +id != btnWatch) clearWatch(+id);
  Bangle.setOptions({ btnLoadTimeout: 0 });
  hideWidgets();
  draw();
}
