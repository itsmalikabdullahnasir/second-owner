/** The instrument of the game: a round dial like those of the old cars. Speed on the outer ring, engine on the inner one. */
export class Dial {
  canvas = document.createElement("canvas");
  private face = document.createElement("canvas");
  private c = this.canvas.getContext("2d")!;
  private size = 0;
  private shown = 0;
  private turns = 0;
  unit: "kmh" | "mph" = "kmh";
  max = 200;
  redline = 6200;

  constructor() { this.canvas.className = "dial"; this.canvas.setAttribute("aria-hidden", "true"); }

  setup(px: number, max: number, redline: number, unit: "kmh" | "mph") {
    this.max = max; this.redline = redline; this.unit = unit;
    const s = (this.size = Math.round(px * Math.min(2, devicePixelRatio)));
    for (const k of [this.canvas, this.face]) { k.width = s; k.height = s; }
    const g = this.face.getContext("2d")!, R = s / 2;
    g.translate(R, R);
    const rim = g.createLinearGradient(-R, -R, R, R);
    rim.addColorStop(0, "#e9e4d8"); rim.addColorStop(0.45, "#8d8a83"); rim.addColorStop(0.55, "#5d5b57"); rim.addColorStop(1, "#c9c5bb");
    g.fillStyle = rim; g.beginPath(); g.arc(0, 0, R * 0.99, 0, 7); g.fill();
    g.fillStyle = "#14171a"; g.beginPath(); g.arc(0, 0, R * 0.93, 0, 7); g.fill();
    const paper = "#efe6d2";
    g.strokeStyle = g.fillStyle = paper;
    g.textAlign = "center"; g.textBaseline = "middle";
    const step = max > 220 ? 40 : 20;
    for (let v = 0; v <= max; v += 5) {
      if (v % 10 && max > 160) continue;
      const a = this.angle(v / max), big = v % step === 0;
      g.lineWidth = big ? R * 0.02 : R * 0.009;
      g.beginPath(); g.moveTo(Math.cos(a) * R * 0.87, Math.sin(a) * R * 0.87); g.lineTo(Math.cos(a) * R * (big ? 0.77 : 0.82), Math.sin(a) * R * (big ? 0.77 : 0.82)); g.stroke();
      if (big) { g.font = `600 ${R * 0.125}px "League Gothic", "Arial Narrow", sans-serif`; g.fillText(String(v), Math.cos(a) * R * 0.655, Math.sin(a) * R * 0.655); }
    }
    // Engine turns: a thin inner arc, red at the end.
    const top = Math.ceil(redline / 1000 + 0.8);
    for (let k = 0; k <= top; k++) { const a = this.angle(k / top); g.fillStyle = k * 1000 >= redline - 300 ? "#e2563c" : "#9db4c4"; g.beginPath(); g.arc(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, R * 0.013, 0, 7); g.fill(); }
    g.strokeStyle = "#a3271f"; g.lineWidth = R * 0.035; g.beginPath(); g.arc(0, 0, R * 0.5, this.angle(redline / 1000 / top), this.angle(1)); g.stroke();
    g.fillStyle = "#9db4c4"; g.font = `500 ${R * 0.085}px "League Gothic", "Arial Narrow", sans-serif`; g.fillText(unit === "kmh" ? "km/h" : "mph", 0, -R * 0.24);
    this.top = top;
  }
  private top = 7;
  private angle = (t: number) => Math.PI * (0.75 + 1.5 * Math.max(0, Math.min(1.02, t)));

  draw(speed: number, rpm: number, gear: number, dt: number, damaged = false) {
    const g = this.c, s = this.size, R = s / 2;
    const v = Math.abs(speed) * (this.unit === "kmh" ? 3.6 : 2.237);
    this.shown += (v - this.shown) * Math.min(1, dt * 14);
    this.turns += (rpm - this.turns) * Math.min(1, dt * 22);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, s, s);
    g.drawImage(this.face, 0, 0);
    g.translate(R, R);
    const a = this.angle(this.shown / this.max), b = this.angle(this.turns / 1000 / this.top);
    g.lineCap = "round";
    g.strokeStyle = this.turns > this.redline * 0.95 ? "#e2563c" : "#9db4c4"; g.lineWidth = R * 0.035; g.beginPath(); g.arc(0, 0, R * 0.44, this.angle(0), b); g.stroke();
    g.fillStyle = "#efe6d2"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `600 ${R * 0.36}px "League Gothic", "Arial Narrow", sans-serif`; g.fillText(String(Math.round(this.shown)), 0, R * 0.06);
    g.fillStyle = "#e2cf9c"; g.font = `600 ${R * 0.24}px "League Gothic", "Arial Narrow", sans-serif`; g.fillText(gear < 0 ? "R" : gear === 0 ? "N" : String(gear), 0, R * 0.62);
    if (damaged) { g.fillStyle = "#e2563c"; g.font = `600 ${R * 0.1}px "League Gothic", "Arial Narrow", sans-serif`; g.fillText("DAMAGE", 0, R * 0.82); }
    // The needle.
    g.save(); g.rotate(a); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = R * 0.05; g.shadowOffsetY = R * 0.03;
    g.fillStyle = "#e8743b"; g.beginPath(); g.moveTo(R * 0.56, -R * 0.022); g.lineTo(R * 0.86, 0); g.lineTo(R * 0.56, R * 0.022); g.fill(); g.restore();
  }
}
