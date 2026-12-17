// Big Clock: 24-hour time as four huge digits, hours above minutes.
// Digits are Atkinson Hyperlegible Next ExtraBold, stored in bigclock.img.
{
  const IMG = "bigclock.img";
  const W = 86, H = 84, SIZE = 3 + Math.ceil(W * H / 8);
  const digit = n => require("Storage").read(IMG, n * SIZE, SIZE);
  let timer;

  const draw = function() {
    const d = new Date();
    const t = ("0" + d.getHours()).substr(-2) + ("0" + d.getMinutes()).substr(-2);
    g.reset().clear();
    for (let i = 0; i < 4; i++) {
      g.drawImage(digit(+t[i]), (i % 2) * 88 + 1, (i >> 1) * 88 + 2);
    }
    if (timer) clearTimeout(timer);
    timer = setTimeout(function() { timer = undefined; draw(); },
                       60000 - (Date.now() % 60000));
  };

  Bangle.setUI({
    mode: "clock",
    remove: function() { if (timer) clearTimeout(timer); timer = undefined; }
  });
  g.clear();
  draw();
}
