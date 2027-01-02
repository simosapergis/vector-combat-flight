const radius = 99;
const cyan = "#72f6ff";
const orange = "#ff9b48";
const green = "#76ff99";

// The aircraft looks down -Z. Rotate the ground plane into its local axes,
// keeping forward at the top even during a bank or a roll.
export function radarPoint(position, contact, yaw, range) {
  const dx = contact.x - position.x;
  const dz = contact.z - position.z;
  const scale = radius / range;
  return {
    x: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) * scale,
    y: (dx * Math.sin(yaw) + dz * Math.cos(yaw)) * scale,
  };
}

export function createRadar(canvas, rangeLabel) {
  const ctx = canvas.getContext("2d");
  ctx.setTransform(2, 0, 0, 2, 240, 240);
  const sweep = ctx.createConicGradient(0, 0, 0);
  sweep.addColorStop(0, "#35ffdf00");
  sweep.addColorStop(0.76, "#35ffdf00");
  sweep.addColorStop(1, "#35ffdf50");

  function circle(r, color, width = 1) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  return (position, yaw, targets, lock, home, lowFuel, time, positions) => {
    // Keep every remaining site and the carrier in view across the training range.
    let farthest = Math.hypot(home.x - position.x, home.z - position.z);
    for (const { g } of targets) {
      if (g.visible) {
        farthest = Math.max(
          farthest,
          Math.hypot(g.position.x - position.x, g.position.z - position.z),
        );
      }
    }
    const range = Math.max(6000, Math.ceil(farthest / 2000) * 2000);
    ctx.clearRect(-120, -120, 240, 240);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 112, 0, Math.PI * 2);
    ctx.fillStyle = "#041c2bef";
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = "#38e5ef18";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, (-Math.PI * 2) / 3, -Math.PI / 3);
    ctx.fill();
    ctx.save();
    ctx.rotate(time * 1.8);
    ctx.fillStyle = sweep;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    ctx.fillStyle = "#55ffe2a8";
    ctx.fillRect(0, 0, radius, 1);
    ctx.restore();
    for (const r of [radius / 3, (radius * 2) / 3, radius])
      circle(r, "#7af8ff55");
    ctx.fillStyle = "#7af8ff45";
    ctx.fillRect(-radius, 0, radius * 2, 1);
    ctx.fillRect(0, -radius, 1, radius * 2);
    ctx.restore();
    circle(112, "#a0efffac", 2);
    ctx.save();
    for (let i = 0; i < 72; i++) {
      ctx.fillStyle = i % 6 === 0 ? cyan : "#89c8d6a6";
      ctx.fillRect(-1, -110, 2, i % 6 === 0 ? 8 : 4);
      ctx.rotate(Math.PI / 36);
    }
    ctx.restore();

    for (const target of targets) {
      if (!target.g.visible || target === lock) continue;
      const { x, y } = radarPoint(position, target.g.position, yaw, range);
      ctx.fillStyle = orange;
      ctx.fillRect(x - 4, y - 4, 8, 8);
    }
    if (positions) {
      ctx.save();
      ctx.font = "bold 18px Barlow, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#041c2b";
      ctx.fillStyle = "#fff";
      positions.forEach((center, i) => {
        if (
          !targets.some((target) => target.position === i && target.g.visible)
        )
          return;
        const { x, y } = radarPoint(position, center, yaw, range);
        // Label the outside of each valley, clear of the paired contacts.
        const side = Math.sign(center.x);
        const labelX = x + side * 16 * Math.cos(yaw);
        const labelY = y + side * 16 * Math.sin(yaw);
        const scale = Math.min(1, 106 / Math.hypot(labelX, labelY));
        ctx.strokeText(i + 1, labelX * scale, labelY * scale);
        ctx.fillText(i + 1, labelX * scale, labelY * scale);
      });
      ctx.restore();
    }
    const ship = radarPoint(position, home, yaw, range);
    ctx.fillStyle = lowFuel ? "#ffdb70" : cyan;
    ctx.fillRect(ship.x - 7, ship.y - 3, 14, 6);
    if (lock?.g.visible) {
      const { x, y } = radarPoint(position, lock.g.position, yaw, range);
      ctx.fillStyle = ctx.strokeStyle = green;
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 9, y - 9, 18, 18);
    }
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(8, 9);
    ctx.lineTo(0, 5);
    ctx.lineTo(-8, 9);
    ctx.fill();
    const label = range / 1000 + " KM";
    if (rangeLabel.textContent !== label) {
      rangeLabel.textContent = label;
    }
  };
}
