// Big Clock for Bangle.js 2.
// Screen 1: 24-hour time as four huge digits, hours above minutes.
// Screen 2: day name (e.g. THU) over month-day (e.g. 12-17).
// Screen 3: battery gauge with a lightning bolt, over the percentage (e.g. 74%).
// Screen 4: Koch Morse trainer. Level number over the newest character (e.g. 2 over M).
//   Swipe up/down to change level; press the button (or tap) to start random
//   5-character groups from the first <level> Koch characters, shown big as they buzz,
//   with the light on; press again (or tap) to stop.
// Screen 5: Morse lookup. A character on the left, its code on the right; swipe up/down
//   through A-Z, 0-9 and the symbols. Press the button (or tap) to play it over and over,
//   with a pause between; press again (or tap) to stop. Light stays on.
// Swipe left or right to change screen; it stays on the screen you left it on.
// The clock takes the button over: a quick press only wakes the watch (light on),
// a double click buzzes the screen in Morse code, showing each character big with its
// dots and dashes filling in underneath (any press stops it), and holding 3 seconds
// opens the app list. The widget bar is hidden.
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
    return { morse: DAYS[d.getDay()] + " " + md,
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

  const SYMS = ".,/?=+-:;'\"()!&@";          // order of the symbol images in abc.img
  // Koch order as in G4FON / IZ2UUF trainers (40 characters)
  const KOCH = "KMRSUAPTLOWI.NJEF0YV,G5/Q9ZH38B?427C1D6X";
  let level = Math.max(1, Math.min(KOCH.length, cfg.koch || 2));
  const charImg = function(ch) {
    if (ch >= "0" && ch <= "9") return img("bigclock.img", +ch);
    if (ch >= "A" && ch <= "Z") return img("bigclock.abc.img", ch.charCodeAt(0) - 65);
    return img("bigclock.abc.img", 26 + SYMS.indexOf(ch));
  };
  const kochPage = function() {
    drawDigits("" + level, 6);
    g.drawImage(charImg(KOCH[level - 1]), 45, 84);
    return { morse: level + " " + KOCH[level - 1], wait: 3600000 };
  };
  const kochGroups = function() {           // 5 random characters from the set
    let t = "";
    for (let i = 0; i < 5; i++) t += KOCH[Math.random() * level | 0];
    return t;
  };

  // Morse lookup: the whole alphabet, numbers, symbols, then prosigns.
  // A prosign is a token like "<SK>": its letters sent run together as one character.
  const PROS = ["AR", "AS", "BK", "BT", "CL", "CT", "KN", "SK", "SN", "SOS", "HH"];
  const LOOK = ("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" + SYMS).split("")
               .concat(PROS.map(p => "<" + p + ">"));
  let look = Math.max(0, Math.min(LOOK.length - 1, cfg.look | 0));
  const lookupPage = function() {
    const tok = LOOK[look];
    drawLabel(tok);
    for (let i = 0; i < CODE[tok].length; i++) drawElement(tok, i, true);
    return { morse: tok, wait: 3600000 };
  };

  // Koch: endless random groups. Lookup: the shown character, repeated with a pause.
  const playLook = function() {
    if (page == KOCH_PAGE) playMorse(kochGroups);
    else playMorse(function() { return LOOK[look]; }, 1000);
  };

  const PAGES = [clockPage, datePage, batteryPage, kochPage, lookupPage];
  const KOCH_PAGE = 3, LOOK_PAGE = 4;
  let shown;

  const draw = function() {
    if (timer) clearTimeout(timer);
    if (morseTimer) {                         // Morse is using the screen: try again soon
      timer = setTimeout(function() { timer = undefined; draw(); }, 1000);
      return;
    }
    g.reset().clear();
    shown = PAGES[page](new Date());
    timer = setTimeout(function() { timer = undefined; draw(); }, shown.wait);
    // the lookup screen keeps the light on (for up to 5 idle minutes); others don't
    if (lookIdle) clearTimeout(lookIdle);
    lookIdle = undefined;
    if (page == LOOK_PAGE) {
      lightOn();
      lookIdle = setTimeout(function() { lookIdle = undefined; lightRestore(); }, 300000);
    } else lightRestore();
  };
  let lookIdle;

  // ---- Morse code on the vibration motor, 20 wpm with standard spacing
  // (dit = 1200 / wpm ms; gaps 1, 3 and 7 dits), the IZ2UUF trainer's default.
  const CODE = {
    "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-",
    "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
    A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.",
    H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.",
    O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-",
    V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
    ".": ".-.-.-", ",": "--..--", "/": "-..-.", "?": "..--..", "=": "-...-",
    "+": ".-.-.", "-": "-....-", ":": "---...", ";": "-.-.-.", "'": ".----.",
    "\"": ".-..-.", "(": "-.--.", ")": "-.--.-", "!": "-.-.--", "&": ".-...", "@": ".--.-."
  };
  PROS.forEach(p => { CODE["<" + p + ">"] = p.split("").map(c => CODE[c]).join(""); });
  const WPM = 20, DIT = 1200 / WPM, DAH = 3 * DIT, GAP = DIT, LETTER = 3 * DIT, WORD = 7 * DIT;
  const DOT_BUZZ = 1.5 * DIT;   // dots buzz a bit longer than a dit, to be felt (timing unchanged)
  let morseTimer;

  // Screen while sending: the character big on the left, its code as a column on the
  // right, read top to bottom (dots a bit under half a dash long). A prosign instead
  // has its name (with overbar) on top and one row per letter underneath. Elements
  // are outlined, and fill in as each one buzzes.
  const EH = 28, DOT = 32, DASH = 72, SP = 6, MX = 96;   // px: element height, widths, gap, column x
  const RH = 20, RG = 8, RDOT = 22, RDASH = 48, RSP = 6; // px: prosign rows
  let boxTok, boxList;
  const boxes = function(tok) {              // element rectangles for a character, cached
    if (tok == boxTok) return boxList;
    const out = [];
    if (tok.length > 1) {                     // prosign: a row per letter, centred
      const parts = tok.slice(1, -1).split("").map(c => CODE[c]);
      let y = 74 + ((102 - parts.length * RH - (parts.length - 1) * RG) >> 1);
      parts.forEach(code => {
        let x = (176 - code.split("").reduce((a, e) => a + (e == "." ? RDOT : RDASH), 0)
                 - RSP * (code.length - 1)) >> 1;
        code.split("").forEach(e => {
          const w = e == "." ? RDOT : RDASH;
          out.push({ x: x, y: y, x2: x + w - 1, y2: y + RH - 1, r: RH >> 1 });
          x += w + RSP;
        });
        y += RH + RG;
      });
    } else {                                  // a column on the right
      const code = CODE[tok];
      const h = Math.min(EH, (176 - SP * (code.length - 1)) / code.length | 0);   // 6 fit
      let y = (176 - code.length * h - SP * (code.length - 1)) >> 1;
      code.split("").forEach(e => {
        out.push({ x: MX, y: y, x2: MX + (e == "." ? DOT : DASH) - 1, y2: y + h - 1, r: h >> 1 });
        y += h + SP;
      });
    }
    boxTok = tok; boxList = out;
    return out;
  };
  const drawElement = function(tok, i, filled) {
    const b = boxes(tok)[i];
    const box = { x: b.x, y: b.y, x2: b.x2, y2: b.y2, r: b.r };
    if (filled) g.fillRect(box);
    else { g.clearRect(box); g.drawRect(box);
           box.x++; box.y++; box.x2--; box.y2--; box.r--; g.drawRect(box); }   // 2px outline
  };
  const drawLabel = function(tok) {           // the big character, or the prosign name
    if (tok.length > 1) g.drawImage(img("bigclock.pro.img", PROS.indexOf(tok.slice(1, -1))), 2, 4);
    else g.drawImage(charImg(tok), 4, 46);
  };
  const drawChar = function(tok) {
    g.reset().clear();
    if (!tok) return;                         // word gap: blank screen
    drawLabel(tok);
    for (let i = 0; i < CODE[tok].length; i++) drawElement(tok, i, false);
  };

  let savedOpts;
  const lightOn = function() {
    if (!savedOpts) {
      const o = Bangle.getOptions();
      savedOpts = { backlightTimeout: o.backlightTimeout, lockTimeout: o.lockTimeout };
      Bangle.setOptions({ backlightTimeout: 0, lockTimeout: 0 });   // stay lit while sending
    }
    Bangle.setLocked(false);
    Bangle.setLCDPower(1);
    if (Bangle.setBacklight) Bangle.setBacklight(1);
  };
  const lightRestore = function() {
    if (savedOpts) { Bangle.setOptions(savedOpts); savedOpts = undefined; }
  };

  const stopMorse = function() {
    const was = !!morseTimer;
    if (morseTimer) clearTimeout(morseTimer);
    morseTimer = undefined;
    Bangle.buzz(0);
    lightRestore();
    if (was) draw();
  };

  // text: a string, or a function giving the next group (trainer: runs until stopped,
  // or 10 minutes at most)
  const playMorse = function(text, pause) {   // pause: ms between repeats (keeps the screen)
    const more = typeof text == "function" ? text : undefined;
    const until = Date.now() + 600000;
    // steps: { ch, code, i (element), on, off }; ch "" = a word gap
    let steps = [];
    const add = function(text) {
    text.split(" ").forEach((word, wi, words) => {
      if (wi) steps.push({ ch: "", on: 0, off: WORD });
      const toks = [];                        // characters, with "<SK>" etc. as one
      for (let k = 0; k < word.length; k++) {
        if (word[k] == "<") { const j = word.indexOf(">", k); toks.push(word.substring(k, j + 1)); k = j; }
        else toks.push(word[k]);
      }
      toks.forEach((ch, ci) => {
        const code = CODE[ch] || "";
        code.split("").forEach((e, i) => {
          const last = i == code.length - 1;
          steps.push({ ch: ch, code: code, i: i, on: e == "." ? DIT : DAH,
                       off: !last ? GAP : ci < toks.length - 1 ? LETTER : 0 });
        });
      });
    });
    };
    add(more ? more() : text);
    lightOn();
    let n = 0, due;                        // when the next step should start
    const after = function(ms) {           // keep to the clock, so drawing time isn't added
      due += ms;
      morseTimer = setTimeout(next, Math.max(0, due - Date.now()));
    };
    const next = function() {
      if (n >= steps.length && more && Date.now() < until) {   // next training group
        steps = [{ ch: "", on: 0, off: pause || WORD, hold: !!pause }]; n = 0;
        add(more());
      }
      if (n >= steps.length) {                // done: back to the normal screen
        morseTimer = setTimeout(function() { morseTimer = undefined; lightRestore(); draw(); }, 800);
        return;
      }
      const s = steps[n++];
      if (due === undefined) due = Date.now();
      if (s.on) Bangle.buzz(s.on == DIT ? DOT_BUZZ : s.on, 1);   // buzz first, draw while it buzzes
      after(s.on + s.off);
      if (!s.ch) { if (!s.hold) drawChar(""); }
      else {
        if (s.i == 0) drawChar(s.ch);
        drawElement(s.ch, s.i, true);
      }
    };
    morseTimer = setTimeout(next, 300);       // a moment to look at the watch
    g.reset().clear();
  };

  // ---- button (taken over from the firmware's own handling)
  const DOUBLE = 1600, LONG = 3000;           // ms: second click within, hold for app list
  let lastPress = 0, longTimer;
  const morseNow = function() { stopMorse(); if (shown) playMorse(shown.morse); };
  const clearTimers = function() {
    if (longTimer) clearTimeout(longTimer);
    longTimer = undefined;
  };
  const onBtn = function(e) {
    clearTimers();
    if (!e.state) return;                     // released
    if (morseTimer) { stopMorse(); lastPress = 0; return; }   // any press stops Morse
    if (page == KOCH_PAGE || page == LOOK_PAGE) {   // one press: train / feel the character
      lastPress = 0;
      playLook();
      longTimer = setTimeout(function() { longTimer = undefined; stopMorse(); Bangle.showLauncher(); }, LONG);
      return;
    }
    const now = Date.now();
    if (now - lastPress < DOUBLE) { lastPress = 0; morseNow(); return; }
    lastPress = now;
    longTimer = setTimeout(function() {
      longTimer = undefined; lastPress = 0; Bangle.showLauncher();
    }, LONG);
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

  const onTouch = function() {
    if (morseTimer) stopMorse();
    else if (page == LOOK_PAGE || page == KOCH_PAGE) playLook();
  };

  const onSwipe = function(lr, ud) {
    if (!lr) {                                // up/down: Koch level, or lookup character
      if (!ud || morseTimer) return;
      if (page == KOCH_PAGE) {
        level = Math.max(1, Math.min(KOCH.length, level - ud));   // swipe up = harder
        cfg.koch = level;
      } else if (page == LOOK_PAGE) {
        look = (look - ud + LOOK.length) % LOOK.length;           // swipe up = next
        cfg.look = look;
      } else return;
      S.writeJSON("bigclock.json", cfg);
      draw();
      return;
    }
    stopMorse();
    page = (page + PAGES.length - lr) % PAGES.length;
    cfg.page = page;
    S.writeJSON("bigclock.json", cfg);        // remember it, even after the app list
    draw();
  };

  const onCharging = function() { if (page == 2) draw(); };
  Bangle.on("charging", onCharging);
  Bangle.on("swipe", onSwipe);
  Bangle.on("touch", onTouch);
  Bangle.on("lock", onLock);
  Bangle.setUI({
    mode: "custom",
    clock: 1,                                 // still counts as the clock face
    remove: function() {
      if (timer) clearTimeout(timer);
      timer = undefined;
      clearTimers();
      stopMorse();
      if (lookIdle) clearTimeout(lookIdle);
      lightRestore();
      clearWatch(btnWatch);
      delete global.bigclockMorse;
      Bangle.setOptions({ btnLoadTimeout: 1500 });
      Bangle.removeListener("swipe", onSwipe);
      Bangle.removeListener("touch", onTouch);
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
