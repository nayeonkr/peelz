/** 화면 전체에 겹친 투명한 도화지. 점은 책상 위의 좌표로 기억해, 창 크기가 바뀌어도 그림이 껍질과 함께 움직인다. */
export class Paint {
  /** pin: 돌려 보는 귤에 그릴 때. { locate(px, py) → 귤에 붙은 점 | null, project(점) → 화면 [x, y] | null(뒤쪽) } */
  pin = null;
  constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.strokes = []; this.line = null; this.eye = { x: 0, y: 0, k: 1 }; }
  /** x, y: 화면 한가운데에 놓인 책상 좌표, k: 책상 길이 1 이 화면에서 몇 px 인지 */
  view(x, y, k) {
    const r = Math.min(devicePixelRatio, 2); this.eye = { x, y, k };
    this.canvas.width = innerWidth * r; this.canvas.height = innerHeight * r; this.ctx.scale(r, r); this.ctx.lineCap = this.ctx.lineJoin = 'round';
    this.#redraw();
  }
  /** px, py: 화면 좌표. color 가 null 이면 지우개, width 는 화면 px */
  begin(px, py, color, width) { this.line = { color, width: width / this.eye.k, pts: [] }; this.strokes.push(this.line); this.to(px, py); }
  to(px, py) {
    const { x, y, k } = this.eye, { pts } = this.line, p = this.pin ? this.pin.locate(px, py) : [x + (px - innerWidth / 2) / k, y - (py - innerHeight / 2) / k];
    this.#segment(this.line, pts.at(-1), p); pts.push(p);
  }
  end() { this.line = null; }
  undo() { this.strokes.pop(); this.#redraw(); }
  refresh() { this.#redraw(); }
  clear() { this.strokes = []; this.line = null; this.#redraw(); }
  #segment({ color, width }, a, b) {
    if (!b) return;
    const c = this.ctx, { x, y, k } = this.eye, at = (p) => (this.pin ? this.pin.project(p) : [(p[0] - x) * k + innerWidth / 2, (y - p[1]) * k + innerHeight / 2]), to = at(b), from = a ? at(a) : to;
    if (!to || !from) return;
    c.globalCompositeOperation = color ? 'source-over' : 'destination-out';
    c.strokeStyle = color ?? '#000'; c.lineWidth = width * k; c.beginPath(); c.moveTo(...from); c.lineTo(...to); c.stroke();
  }
  #redraw() {
    this.ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const s of this.strokes) s.pts.forEach((p, i) => this.#segment(s, s.pts[i - 1], p));
  }
}
