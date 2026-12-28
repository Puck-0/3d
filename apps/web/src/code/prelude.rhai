// Script helpers, appended after every user script (so error line numbers do not move).

// Clamped uniform knot k for `count` control points of degree p (the same knots the viewer uses).
fn g2_knot(k, count, p) {
  if k <= p { 0.0 } else if k >= count { 1.0 } else { (k - p).to_float() / (count - p).to_float() }
}

// A control point in homogeneous form [wx, wy, wz, w], so weighted surfaces join exactly too.
fn g2_lift(q) {
  let w = if q.len() > 3 { q[3] * 1.0 } else { 1.0 };
  [q[0] * w, q[1] * w, q[2] * w, w]
}

// Returns new rows for surface b so that it continues surface a (after a's last row) with G2 continuity.
// Both surfaces need the same number of points per row and the same degree along the rows.
// Only the first three rows of b are replaced.
fn match_g2(a, b, degree) {
  let n = a.len();
  let m = b.len();
  if n < 3 || m < 3 { throw "match_g2: each surface needs at least 3 rows"; }
  let p = if degree < n - 1 { degree } else { n - 1 };
  let r = if degree < m - 1 { degree } else { m - 1 };
  if p > 7 { p = 7; }
  if r > 7 { r = 7; }
  if p < 2 || r < 2 { throw "match_g2: the degree must be 2 or more"; }
  let cols = a[0].len();
  for row in a { if row.len() != cols { throw "match_g2: every row needs the same number of points"; } }
  for row in b { if row.len() != cols { throw "match_g2: both surfaces need the same number of points per row"; } }

  // End derivative factors of a (at u = 1) and start factors of b (at u = 0).
  let a1 = p / (g2_knot(n - 1 + p, n, p) - g2_knot(n - 1, n, p));
  let a0 = p / (g2_knot(n - 2 + p, n, p) - g2_knot(n - 2, n, p));
  let a2 = (p - 1) / (g2_knot(n + p - 2, n, p) - g2_knot(n - 1, n, p));
  let b1 = r / (g2_knot(r + 1, m, r) - g2_knot(1, m, r));
  let span2 = g2_knot(r + 1, m, r) - g2_knot(2, m, r);
  let span12 = g2_knot(r + 2, m, r) - g2_knot(2, m, r);

  // One scale for the whole seam, keeping b's original spacing: a different scale per column would ripple.
  let mine = 0.0;
  let theirs = 0.0;
  for j in 0..cols {
    let end = g2_lift(a[n - 1][j]);
    let prev = g2_lift(a[n - 2][j]);
    let next = g2_lift(b[1][j]);
    let x = 0.0;
    let y = 0.0;
    for k in 0..3 {
      x += (next[k] - end[k]) * (next[k] - end[k]);
      y += (end[k] - prev[k]) * (end[k] - prev[k]);
    }
    mine += sqrt(x) * b1;
    theirs += sqrt(y) * a1;
  }
  if theirs < 0.000001 || mine < 0.000001 { throw "match_g2: the rows at the seam must not coincide"; }
  let s = mine / theirs;

  let out = b;
  for j in 0..cols {
    let q0 = g2_lift(a[n - 1][j]);
    let q1 = g2_lift(a[n - 2][j]);
    let q2 = g2_lift(a[n - 3][j]);
    let first = [];
    let second = [];
    let third = [];
    for k in 0..4 {
      let last = a1 * (q0[k] - q1[k]);
      let before = a0 * (q1[k] - q2[k]);
      let d1 = s * last;
      let d2 = s * s * a2 * (last - before);
      let c1 = q0[k] + d1 / b1;
      let slope = d1 + d2 * span2 / (r - 1);
      first.push(q0[k]);
      second.push(c1);
      third.push(c1 + slope * span12 / r);
    }
    for i in 0..3 {
      let h = if i == 0 { first } else if i == 1 { second } else { third };
      if h[3] <= 0.0 { throw "match_g2: the weights change too fast to join"; }
      out[i][j] = [h[0] / h[3], h[1] / h[3], h[2] / h[3], h[3]];
    }
  }
  out
}

// Curves. Points are [x,y,z]; n is the number of samples along each span.
fn mix4(a, b, c, d, wa, wb, wc, wd) {
  let out = [];
  for k in 0..3 { out.push(wa * a[k] + wb * b[k] + wc * c[k] + wd * d[k]); }
  out
}
// One Bezier curve with any number of control points.
fn bezier(points, n) {
  let out = [];
  for s in 0..(n + 1) {
    let t = s.to_float() / n.to_float();
    let p = points;
    while p.len() > 1 {
      let next = [];
      for i in 0..(p.len() - 1) { next.push(mix4(p[i], p[i+1], p[i], p[i], 1.0 - t, t, 0.0, 0.0)); }
      p = next;
    }
    out.push(p[0]);
  }
  out
}
// Uniform cubic B-spline: smooth, stays near the points. Needs at least 4.
fn bspline(points, n) {
  let out = [];
  for i in 0..(points.len() - 3) {
    let first = if i == 0 { 0 } else { 1 };
    for s in first..(n + 1) {
      let t = s.to_float() / n.to_float();
      let u = 1.0 - t;
      out.push(mix4(points[i], points[i+1], points[i+2], points[i+3],
        u*u*u / 6.0, (3.0*t*t*t - 6.0*t*t + 4.0) / 6.0, (-3.0*t*t*t + 3.0*t*t + 3.0*t + 1.0) / 6.0, t*t*t / 6.0));
    }
  }
  out
}
// Catmull-Rom: passes through every point.
fn catmull(points, n) {
  let out = [];
  let last = points.len() - 1;
  for i in 0..last {
    let a = points[if i == 0 { 0 } else { i - 1 }];
    let d = points[if i + 2 > last { last } else { i + 2 }];
    let first = if i == 0 { 0 } else { 1 };
    for s in first..(n + 1) {
      let t = s.to_float() / n.to_float();
      out.push(mix4(a, points[i], points[i+1], d,
        (-t*t*t + 2.0*t*t - t) / 2.0, (3.0*t*t*t - 5.0*t*t + 2.0) / 2.0, (-3.0*t*t*t + 4.0*t*t + t) / 2.0, (t*t*t - t*t) / 2.0));
    }
  }
  out
}
// Coons patch: rows of points filling four boundary curves, for nurbs(rows, 1, 1, thickness).
// bottom and top run the same way and have equal length; so do left and right.
fn coons(bottom, top, left, right) {
  let n = bottom.len() - 1;
  let m = left.len() - 1;
  if top.len() != n + 1 || right.len() != m + 1 { throw "coons: opposite curves need the same number of points"; }
  for pair in [[bottom[0], left[0]], [bottom[n], right[0]], [top[0], left[m]], [top[n], right[m]]] {
    for k in 0..3 { if abs((pair[0][k] - pair[1][k]).to_float()) > 0.001 { throw "coons: the curves must meet at the corners"; } }
  }
  let rows = [];
  for j in 0..(m + 1) {
    let v = j.to_float() / m.to_float();
    let row = [];
    for i in 0..(n + 1) {
      let u = i.to_float() / n.to_float();
      let p = [];
      for k in 0..3 {
        p.push((1.0 - v) * bottom[i][k] + v * top[i][k] + (1.0 - u) * left[j][k] + u * right[j][k]
          - ((1.0 - u) * (1.0 - v) * bottom[0][k] + u * (1.0 - v) * bottom[n][k] + (1.0 - u) * v * top[0][k] + u * v * top[n][k]));
      }
      row.push(p);
    }
    rows.push(row);
  }
  rows
}
