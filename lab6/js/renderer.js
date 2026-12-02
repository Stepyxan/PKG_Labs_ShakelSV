const Renderer3D = (() => {
    const COLORS = {
        background: "#ffffff",
        grid: "#e2e8f0",
        gridZero: "#cbd5e1",
        axisX: "#dc2626",
        axisY: "#16a34a",
        axisZ: "#2563eb",
        wireframe: "#1e3a8a",
        vertex: "#2563eb",
        rotAxis: "#ea580c",
        text: "#475569"
    };

    function prepareCanvas(canvas) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        const width = Math.max(1, Math.floor(rect.width));
        const height = Math.max(1, Math.floor(rect.height));

        if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
            canvas.width = Math.floor(width * dpr);
            canvas.height = Math.floor(height * dpr);
        }

        const ctx = canvas.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = COLORS.background;
        ctx.fillRect(0, 0, width, height);

        return { ctx, width, height };
    }

    function project3D(point, camera, width, height) {
        const [x, y, z] = point;
        const cosY = Math.cos(camera.yaw);
        const sinY = Math.sin(camera.yaw);
        const cosP = Math.cos(camera.pitch);
        const sinP = Math.sin(camera.pitch);

        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;

        const y2 = y * cosP - z1 * sinP;
        const z2 = y * sinP + z1 * cosP;

        const depth = camera.distance - z2;
        if (depth < 0.25) {
            return null;
        }

        const fov = Math.min(width, height) * 0.92;
        const factor = fov / depth;

        return {
            x: width / 2 + x1 * factor,
            y: height / 2 - y2 * factor,
            depth
        };
    }

    function drawSegment3D(ctx, p1, p2, camera, width, height, color, lineWidth, dashed) {
        const a = project3D(p1, camera, width, height);
        const b = project3D(p2, camera, width, height);
        if (!a || !b) {
            return;
        }

        ctx.save();
        ctx.beginPath();
        if (dashed) {
            ctx.setLineDash([6, 4]);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
    }

    function render3DView(canvas, vertices, edges, state) {
        const { ctx, width, height } = prepareCanvas(canvas);
        const { camera, options, transform } = state;

        if (options.showGrid) {
            const limit = 5;
            for (let i = -limit; i <= limit; i++) {
                const color = i === 0 ? COLORS.gridZero : COLORS.grid;
                drawSegment3D(ctx, [-limit, 0, i], [limit, 0, i], camera, width, height, color, 1, false);
                drawSegment3D(ctx, [i, 0, -limit], [i, 0, limit], camera, width, height, color, 1, false);
            }
        }

        if (options.showAxes) {
            const axisLen = 4.5;
            const axes = [
                { from: [-axisLen, 0, 0], to: [axisLen, 0, 0], color: COLORS.axisX, label: "X" },
                { from: [0, -axisLen, 0], to: [0, axisLen, 0], color: COLORS.axisY, label: "Y" },
                { from: [0, 0, -axisLen], to: [0, 0, axisLen], color: COLORS.axisZ, label: "Z" }
            ];

            for (const axis of axes) {
                drawSegment3D(ctx, axis.from, axis.to, camera, width, height, axis.color, 1.6, false);
                const tip = project3D(axis.to, camera, width, height);
                if (tip) {
                    ctx.fillStyle = axis.color;
                    ctx.font = "bold 12px -apple-system, sans-serif";
                    ctx.fillText(axis.label, tip.x + 6, tip.y + 4);
                }
            }
        }

        if (options.showRotAxis) {
            const [ux, uy, uz] = transform.axisDir;
            const len = Math.hypot(ux, uy, uz);
            if (len > 1e-6) {
                const scale = 5 / len;
                const [px, py, pz] = transform.axisPoint;
                const start = [px - ux * scale, py - uy * scale, pz - uz * scale];
                const end = [px + ux * scale, py + uy * scale, pz + uz * scale];
                drawSegment3D(ctx, start, end, camera, width, height, COLORS.rotAxis, 1.6, true);

                const pt = project3D(transform.axisPoint, camera, width, height);
                if (pt) {
                    ctx.fillStyle = COLORS.rotAxis;
                    ctx.beginPath();
                    ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }

        const projected = vertices.map((v) => project3D(v, camera, width, height));

        ctx.strokeStyle = COLORS.wireframe;
        ctx.lineWidth = 1.9;
        ctx.lineJoin = "round";
        ctx.beginPath();
        for (const [i, j] of edges) {
            const a = projected[i];
            const b = projected[j];
            if (a && b) {
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
            }
        }
        ctx.stroke();

        if (options.showVertices) {
            ctx.fillStyle = COLORS.vertex;
            for (const p of projected) {
                if (p) {
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
    }

    function renderOrthoView(canvas, vertices, edges, plane, state) {
        const { ctx, width, height } = prepareCanvas(canvas);
        const { options } = state;

        const configs = {
            Oxy: { hIdx: 0, vIdx: 1, hLabel: "X", vLabel: "Y", hColor: COLORS.axisX, vColor: COLORS.axisY },
            Oxz: { hIdx: 0, vIdx: 2, hLabel: "X", vLabel: "Z", hColor: COLORS.axisX, vColor: COLORS.axisZ },
            Oyz: { hIdx: 1, vIdx: 2, hLabel: "Y", vLabel: "Z", hColor: COLORS.axisY, vColor: COLORS.axisZ }
        };

        const cfg = configs[plane];
        const cx = width / 2;
        const cy = height / 2;
        const ppu = Math.min(width, height) / 11;

        const toScreen = (v) => ({
            x: cx + v[cfg.hIdx] * ppu,
            y: cy - v[cfg.vIdx] * ppu
        });

        const gridMax = Math.ceil(Math.max(width, height) / (2 * ppu));
        ctx.strokeStyle = COLORS.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = -gridMax; i <= gridMax; i++) {
            const gx = cx + i * ppu;
            const gy = cy - i * ppu;
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, height);
            ctx.moveTo(0, gy);
            ctx.lineTo(width, gy);
        }
        ctx.stroke();

        if (options.showAxes) {
            ctx.lineWidth = 1.4;
            ctx.strokeStyle = cfg.hColor;
            ctx.beginPath();
            ctx.moveTo(10, cy);
            ctx.lineTo(width - 10, cy);
            ctx.stroke();

            ctx.strokeStyle = cfg.vColor;
            ctx.beginPath();
            ctx.moveTo(cx, height - 10);
            ctx.lineTo(cx, 10);
            ctx.stroke();

            ctx.font = "bold 11px -apple-system, sans-serif";
            ctx.fillStyle = cfg.hColor;
            ctx.fillText(cfg.hLabel, width - 18, cy - 6);

            ctx.fillStyle = cfg.vColor;
            ctx.fillText(cfg.vLabel, cx + 6, 18);

            ctx.fillStyle = COLORS.text;
            ctx.font = "10px Consolas, monospace";
            for (let i = -4; i <= 4; i++) {
                if (i === 0) continue;
                const tx = cx + i * ppu;
                const ty = cy - i * ppu;
                if (tx > 18 && tx < width - 18) {
                    ctx.fillText(String(i), tx - 4, cy + 12);
                }
                if (ty > 18 && ty < height - 12) {
                    ctx.fillText(String(i), cx + 5, ty + 3);
                }
            }
        }

        const projected = vertices.map(toScreen);

        ctx.strokeStyle = COLORS.wireframe;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (const [i, j] of edges) {
            const a = projected[i];
            const b = projected[j];
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();

        if (options.showVertices) {
            ctx.fillStyle = COLORS.vertex;
            for (const p of projected) {
                ctx.beginPath();
                ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    return {
        render3DView,
        renderOrthoView
    };
})();