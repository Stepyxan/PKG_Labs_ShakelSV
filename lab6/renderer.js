const Renderer3D = (() => {
    const COLORS = {
        background: "#0f172a",
        grid: "#1e293b",
        gridZero: "#334155",
        axisX: "#f87171",
        axisY: "#4ade80",
        axisZ: "#60a5fa",
        wireframe: "#38bdf8",
        vertex: "#7dd3fc",
        rotAxis: "#fb923c",
        text: "#94a3b8",
        baseRgb: [56, 189, 248],
        holeRgb: [14, 165, 233]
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

    function getCameraBasis(camera) {
        const cosP = Math.cos(camera.pitch);
        const sinP = Math.sin(camera.pitch);
        const cosY = Math.cos(camera.yaw);
        const sinY = Math.sin(camera.yaw);

        const target = [0, 0, 0];
        const eye = [
            camera.distance * cosP * sinY,
            camera.distance * sinP,
            camera.distance * cosP * cosY
        ];
        const up = [0, 1, 0];
        const viewMatrix = Math3D.lookAt(eye, target, up);
        return { eye, target, viewMatrix };
    }

    function drawSegmentClip(ctx, p1, p2, vpMatrix, width, height, color, lineWidth, dashed) {
        const c1 = Math3D.transformHomogeneous(vpMatrix, [p1[0], p1[1], p1[2], 1]);
        const c2 = Math3D.transformHomogeneous(vpMatrix, [p2[0], p2[1], p2[2], 1]);
        const s1 = Math3D.projectClipToScreen(c1, width, height);
        const s2 = Math3D.projectClipToScreen(c2, width, height);
        if (!s1 || !s2) return;

        ctx.save();
        ctx.beginPath();
        if (dashed) ctx.setLineDash([6, 4]);
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.moveTo(s1.x, s1.y);
        ctx.lineTo(s2.x, s2.y);
        ctx.stroke();
        ctx.restore();
    }

    function rasterizeZBufferTriangles(ctx, width, height, vertices, triangles, vpMatrix, modelMatrix, eye, lightPos, options) {
        const wInt = Math.max(1, Math.floor(width));
        const hInt = Math.max(1, Math.floor(height));
        const depthBuffer = new Float32Array(wInt * hInt);
        depthBuffer.fill(Infinity);

        const imgData = ctx.getImageData(0, 0, wInt, hInt);
        const data = imgData.data;
        const isMirrored = Math3D.linearDet3x3(modelMatrix) < 0;

        for (const tri of triangles) {
            const [i0, i1, i2, kind] = tri;
            const p0 = vertices[i0];
            const p1 = vertices[i1];
            const p2 = vertices[i2];

            const e1 = Math3D.subVec3(p1, p0);
            const e2 = Math3D.subVec3(p2, p0);
            let normal = Math3D.normalizeVec3(Math3D.crossVec3(e1, e2));
            if (isMirrored) {
                normal = [-normal[0], -normal[1], -normal[2]];
            }

            const centroid = [
                (p0[0] + p1[0] + p2[0]) / 3,
                (p0[1] + p1[1] + p2[1]) / 3,
                (p0[2] + p1[2] + p2[2]) / 3
            ];
            const viewDir = Math3D.normalizeVec3(Math3D.subVec3(eye, centroid));
            const ndotv = Math3D.dotVec3(normal, viewDir);

            if (options.showCulling && kind !== "hole" && ndotv <= 0) {
                continue;
            }

            const s0 = Math3D.projectClipToScreen(Math3D.transformHomogeneous(vpMatrix, [p0[0], p0[1], p0[2], 1]), wInt, hInt);
            const s1 = Math3D.projectClipToScreen(Math3D.transformHomogeneous(vpMatrix, [p1[0], p1[1], p1[2], 1]), wInt, hInt);
            const s2 = Math3D.projectClipToScreen(Math3D.transformHomogeneous(vpMatrix, [p2[0], p2[1], p2[2], 1]), wInt, hInt);
            if (!s0 || !s1 || !s2) continue;

            const minX = Math.max(0, Math.floor(Math.min(s0.x, s1.x, s2.x)));
            const maxX = Math.min(wInt - 1, Math.ceil(Math.max(s0.x, s1.x, s2.x)));
            const minY = Math.max(0, Math.floor(Math.min(s0.y, s1.y, s2.y)));
            const maxY = Math.min(hInt - 1, Math.ceil(Math.max(s0.y, s1.y, s2.y)));

            const denom = (s1.y - s2.y) * (s0.x - s2.x) + (s2.x - s1.x) * (s0.y - s2.y);
            if (Math.abs(denom) < 1e-7) continue;

            const lightDir = Math3D.normalizeVec3(Math3D.subVec3(lightPos, centroid));
            const shadeNormal = kind === "hole" ? [-normal[0], -normal[1], -normal[2]] : normal;
            const lambert = Math.max(0, Math3D.dotVec3(shadeNormal, lightDir));
            const ambient = kind === "hole" ? 0.24 : 0.18;
            const intensity = Math.min(1, ambient + 0.82 * lambert);

            const rgb = kind === "hole" ? COLORS.holeRgb : COLORS.baseRgb;
            const r = Math.round(rgb[0] * intensity + 12 * (1 - intensity));
            const g = Math.round(rgb[1] * intensity + 20 * (1 - intensity));
            const b = Math.round(rgb[2] * intensity + 36 * (1 - intensity));

            for (let py = minY; py <= maxY; py++) {
                for (let px = minX; px <= maxX; px++) {
                    const cx = px + 0.5;
                    const cy = py + 0.5;

                    const w0 = ((s1.y - s2.y) * (cx - s2.x) + (s2.x - s1.x) * (cy - s2.y)) / denom;
                    const w1 = ((s2.y - s0.y) * (cx - s2.x) + (s0.x - s2.x) * (cy - s2.y)) / denom;
                    const w2 = 1 - w0 - w1;

                    if (w0 >= -1e-4 && w1 >= -1e-4 && w2 >= -1e-4) {
                        const z = w0 * s0.z + w1 * s1.z + w2 * s2.z;
                        const idx = py * wInt + px;
                        if (z < depthBuffer[idx]) {
                            depthBuffer[idx] = z;
                            const pIdx = idx * 4;
                            data[pIdx] = r;
                            data[pIdx + 1] = g;
                            data[pIdx + 2] = b;
                            data[pIdx + 3] = 255;
                        }
                    }
                }
            }
        }

        ctx.putImageData(imgData, 0, 0);
    }

    function render3DView(canvas, vertices, edges, triangles, modelMatrix, state) {
        const { ctx, width, height } = prepareCanvas(canvas);
        const { camera, options, transform, light } = state;
        const { eye, viewMatrix } = getCameraBasis(camera);
        const aspect = width / Math.max(1, height);
        const projMatrix = Math3D.perspective(45, aspect, 0.2, 100);
        const vpMatrix = Math3D.multiply(projMatrix, viewMatrix);

        if (options.showGrid) {
            const limit = 5;
            for (let i = -limit; i <= limit; i++) {
                const color = i === 0 ? COLORS.gridZero : COLORS.grid;
                drawSegmentClip(ctx, [-limit, 0, i], [limit, 0, i], vpMatrix, width, height, color, 1, false);
                drawSegmentClip(ctx, [i, 0, -limit], [i, 0, limit], vpMatrix, width, height, color, 1, false);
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
                drawSegmentClip(ctx, axis.from, axis.to, vpMatrix, width, height, axis.color, 1.6, false);
                const tipScreen = Math3D.projectClipToScreen(
                    Math3D.transformHomogeneous(vpMatrix, [axis.to[0], axis.to[1], axis.to[2], 1]),
                    width,
                    height
                );
                if (tipScreen) {
                    ctx.fillStyle = axis.color;
                    ctx.font = "bold 12px -apple-system, sans-serif";
                    ctx.fillText(axis.label, tipScreen.x + 6, tipScreen.y + 4);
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
                drawSegmentClip(ctx, start, end, vpMatrix, width, height, COLORS.rotAxis, 1.6, true);

                const ptScreen = Math3D.projectClipToScreen(
                    Math3D.transformHomogeneous(vpMatrix, [px, py, pz, 1]),
                    width,
                    height
                );
                if (ptScreen) {
                    ctx.fillStyle = COLORS.rotAxis;
                    ctx.beginPath();
                    ctx.arc(ptScreen.x, ptScreen.y, 4, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }

        if (options.showSolid && triangles && triangles.length > 0) {
            rasterizeZBufferTriangles(ctx, width, height, vertices, triangles, vpMatrix, modelMatrix, eye, light, options);
        } else {
            const projected = vertices.map((v) =>
                Math3D.projectClipToScreen(Math3D.transformHomogeneous(vpMatrix, [v[0], v[1], v[2], 1]), width, height)
            );
            const isMirrored = Math3D.linearDet3x3(modelMatrix) < 0;

            ctx.strokeStyle = COLORS.wireframe;
            ctx.lineWidth = 1.6;
            ctx.lineJoin = "round";

            if (options.showCulling && triangles && triangles.length > 0) {
                ctx.beginPath();
                for (const tri of triangles) {
                    const [i0, i1, i2, kind] = tri;
                    const p0 = vertices[i0];
                    const p1 = vertices[i1];
                    const p2 = vertices[i2];
                    let n = Math3D.normalizeVec3(Math3D.crossVec3(Math3D.subVec3(p1, p0), Math3D.subVec3(p2, p0)));
                    if (isMirrored) n = [-n[0], -n[1], -n[2]];
                    const c = [(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3, (p0[2] + p1[2] + p2[2]) / 3];
                    const vDir = Math3D.normalizeVec3(Math3D.subVec3(eye, c));
                    if (kind !== "hole" && Math3D.dotVec3(n, vDir) <= 0) continue;

                    const s0 = projected[i0];
                    const s1 = projected[i1];
                    const s2 = projected[i2];
                    if (s0 && s1 && s2) {
                        ctx.moveTo(s0.x, s0.y);
                        ctx.lineTo(s1.x, s1.y);
                        ctx.lineTo(s2.x, s2.y);
                        ctx.closePath();
                    }
                }
                ctx.stroke();
            } else {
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
            }

            if (options.showVertices) {
                ctx.fillStyle = COLORS.vertex;
                for (const p of projected) {
                    if (p) {
                        ctx.beginPath();
                        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
                        ctx.fill();
                    }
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
        ctx.lineWidth = 1.5;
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
                    ctx.arc(p.x, p.y, 2.1, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
    }

    return {
        render3DView,
        renderOrthoView
    };
})();