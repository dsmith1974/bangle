// Big Clock for Bangle.js 2.
// Screen 1: 24-hour time as four huge digits, hours above minutes.
// Screen 2: ISO 8601 date and time (Z, or +01 in summer time), then day and battery.
// Swipe left or right to change screen. It goes back to screen 1 when the watch locks.
// Font: Atkinson Hyperlegible (Next ExtraBold for the digits, Mono ExtraBold for screen 2).
{
  const S = require("Storage");
  const W = 86, H = 84, SIZE = 3 + Math.ceil(W * H / 8);
  const digit = n => S.read("bigclock.img", n * SIZE, SIZE);
  const F = S.readJSON("bigclock.fonts.json");
  const font = n => g.setFontCustom(S.read("bigclock." + n + ".bin"), 32,
                                    S.read("bigclock." + n + ".w"), F[n].h);
  const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const p2 = n => ("0" + n).substr(-2);
  let page = 0, timer;

  const clockPage = function(d) {
    const t = p2(d.getHours()) + p2(d.getMinutes());
    for (let i = 0; i < 4; i++)
      g.drawImage(digit(+t[i]), (i % 2) * 88 + 1, (i >> 1) * 88 + 2);
    return 60000 - (d.getTime() % 60000);               // next minute
  };

  const infoPage = function(d) {
    const off = -d.getTimezoneOffset();                  // minutes ahead of UTC
    const zone = off ? (off > 0 ? "+" : "-") + p2(Math.abs(off) / 60 | 0) +
                       (off % 60 ? ":" + p2(Math.abs(off) % 60) : "") : "Z";
    const lines = [
      ["small", d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate())],
      ["small", "T" + p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds()) + zone],
      ["big", DAYS[d.getDay()] + " " + E.getBattery() + "%"]
    ];
    const gap = (176 - lines.reduce((a, l) => a + F[l[0]].h, 0)) / 4 | 0;
    let y = gap;
    g.setFontAlign(0, -1);
    lines.forEach(l => { font(l[0]); g.drawString(l[1], 88, y); y += F[l[0]].h + gap; });
    return 1000 - (d.getTime() % 1000);                 // next second
  };

  const PAGES = [clockPage, infoPage];

  const draw = function() {
    if (timer) clearTimeout(timer);
    g.reset().clear();
    const wait = PAGES[page](new Date());
    timer = setTimeout(function() { timer = undefined; draw(); }, wait);
  };

  const onSwipe = function(lr) {
    if (!lr) return;                                     // ignore up/down
    page = (page + PAGES.length - lr) % PAGES.length;
    draw();
  };
  const onLock = function(locked) {
    if (locked && page) { page = 0; draw(); }
  };

  Bangle.on("swipe", onSwipe);
  Bangle.on("lock", onLock);
  Bangle.setUI({
    mode: "clock",
    remove: function() {
      if (timer) clearTimeout(timer);
      timer = undefined;
      Bangle.removeListener("swipe", onSwipe);
      Bangle.removeListener("lock", onLock);
    }
  });
  draw();
}
