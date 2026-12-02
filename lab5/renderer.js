class SceneRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");
        this.scale = 45;
        this.offsetX = 0;
        this.offsetY = 0;
        this.width = 0;
        this.height = 0;
        this.resize();
    }

    resize() {
        const rect = this.canvas.parentElement.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        this.width = rect.width;
        this.height = rect.height;
        this.canvas.width = Math.round(rect.width * dpr);
        this.canvas.height = Math.round(rect.height * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resetView(scale = 45) {
        this.scale = scale;
        this.offsetX = 0;
        this.offsetY = 0;
    }

    worldToScreen(wx, wy) {
        return {
            x: this.width / 2 + this.offsetX + wx * this.scale,
            y: this.height / 2 + this.offsetY - wy * this.scale
        };
    }

    screenToWorld(sx, sy) {
        return {
            x: (sx - this.width / 2 - this.offsetX) / this.scale,
            y: -(sy - this.height / 2 - this.offsetY) / this.scale
        };
    }

    computeGridStep() {
        const rawStep = 64 / this.scale;
        const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
        const normalized = rawStep / magnitude;
        if (normalized < 1.5) return magnitude;
        if (normalized < 3.5) return 2 * magnitude;
        if (normalized < 7.5) return 5 * magnitude;
        return 10 * magnitude;
    }

    formatTick(value) {
        if (Math.abs(value) < 1e-9) return "0";
        return Number(value.toPrecision(6)).toString();
    }

    drawGridAndAxes() {
        const ctx = this.ctx;
        const step = this.computeGridStep();
        const topLeft = this.screenToWorld(0, 0);
        const bottomRight = this.screenToWorld(this.width, this.height);

        const startX = Math.floor(topLeft.x / step) * step;
        const endX = Math.ceil(bottomRight.x / step) * step;
        const startY = Math.floor(bottomRight.y / step) * step;
        const endY = Math.ceil(topLeft.y / step) * step;

        ctx.lineWidth = 1;
        ctx.strokeStyle = "#f1f5f9";
        ctx.beginPath();
        for (let x = startX; x <= endX; x += step) {
            const sx = this.worldToScreen(x, 0).x;
            ctx.moveTo(sx, 0);
            ctx.lineTo(sx, this.height);
        }
        for (let y = startY; y <= endY; y += step) {
            const sy = this.worldToScreen(0, y).y;
            ctx.moveTo(0, sy);
            ctx.lineTo(this.width, sy);
        }
        ctx.stroke();

        const origin = this.worldToScreen(0, 0);
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, origin.y);
        ctx.lineTo(this.width, origin.y);
        ctx.moveTo(origin.x, 0);
        ctx.lineTo(origin.x, this.height);
        ctx.stroke();

        ctx.fillStyle = "#64748b";
        ctx.font = "11px -apple-system, BlinkMacSystemFont, sans-serif";

        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        for (let x = startX; x <= endX; x += step) {
            if (Math.abs(x) < step * 0.01) continue;
            const sx = this.worldToScreen(x, 0).x;
            const labelY = Math.min(Math.max(origin.y + 6, 6), this.height - 18);
            ctx.fillText(this.formatTick(x), sx, labelY);
        }

        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        for (let y = startY; y <= endY; y += step) {
            if (Math.abs(y) < step * 0.01) continue;
            const sy = this.worldToScreen(0, y).y;
            const labelX = Math.min(Math.max(origin.x - 6, 32), this.width - 6);
            ctx.fillText(this.formatTick(y), labelX, sy);
        }
    }

    drawQuadtree(tree) {
        if (!tree) return;
        const ctx = this.ctx;
        ctx.save();
        ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
        ctx.lineWidth = 0.8;
        ctx.beginPath();

        const stack = [tree.root];
        while (stack.length > 0) {
            const node = stack.pop();
            const p1 = this.worldToScreen(node.xmin, node.ymax);
            const p2 = this.worldToScreen(node.xmax, node.ymin);
            if (p2.x - p1.x < 4) continue;
            ctx.rect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
            if (node.children) {
                stack.push(node.children[0], node.children[1], node.children[2], node.children[3]);
            }
        }
        ctx.stroke();
        ctx.restore();
    }

    drawWindow(win) {
        const ctx = this.ctx;
        const p1 = this.worldToScreen(win.xmin, win.ymax);
        const p2 = this.worldToScreen(win.xmax, win.ymin);

        ctx.save();
        ctx.fillStyle = "rgba(37, 99, 235, 0.07)";
        ctx.strokeStyle = "#2563eb";
        ctx.lineWidth = 2;
        ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
        ctx.strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
        ctx.restore();
    }

    drawSegment(seg, color, lineWidth, dashed = false) {
        const ctx = this.ctx;
        const p1 = this.worldToScreen(seg.x1, seg.y1);
        const p2 = this.worldToScreen(seg.x2, seg.y2);

        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = "round";
        if (dashed) ctx.setLineDash([6, 4]);

        if (Geometry.eq(seg.x1, seg.x2) && Geometry.eq(seg.y1, seg.y2)) {
            ctx.beginPath();
            ctx.arc(p1.x, p1.y, lineWidth + 2, 0, Math.PI * 2);
            ctx.fill();
        } else {
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
        }
        ctx.restore();
    }

    drawPolygons(rings, strokeColor, fillColor, lineWidth, dashed = false) {
        if (!rings || rings.length === 0) return;
        const ctx = this.ctx;
        ctx.save();
        ctx.strokeStyle = strokeColor;
        ctx.fillStyle = fillColor;
        ctx.lineWidth = lineWidth;
        ctx.lineJoin = "round";
        if (dashed) ctx.setLineDash([6, 4]);

        ctx.beginPath();
        for (const ring of rings) {
            if (!ring || ring.length < 2) continue;
            const first = this.worldToScreen(ring[0].x, ring[0].y);
            ctx.moveTo(first.x, first.y);
            for (let i = 1; i < ring.length; i++) {
                const pt = this.worldToScreen(ring[i].x, ring[i].y);
                ctx.lineTo(pt.x, pt.y);
            }
            ctx.closePath();
        }
        if (fillColor) ctx.fill("evenodd");
        ctx.stroke();
        ctx.restore();
    }

    drawBigData(state) {
        const ctx = this.ctx;
        if (state.bigData.showQuadtree && state.bigData.tree) {
            this.drawQuadtree(state.bigData.tree);
        }

        const store = state.bigData.store;
        if (store) {
            const c = store.coords;
            const step = Math.max(1, Math.floor(store.count / 1800));
            ctx.save();
            ctx.strokeStyle = "rgba(239, 68, 68, 0.16)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let i = 0; i < store.count; i += step) {
                const base = i * 4;
                const p1 = this.worldToScreen(c[base], c[base + 1]);
                const p2 = this.worldToScreen(c[base + 2], c[base + 3]);
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
            }
            ctx.stroke();
            ctx.restore();
        }

        const clipped = state.bigData.clipped;
        ctx.save();
        ctx.strokeStyle = "#10b981";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        const maxDraw = Math.min(clipped.length, 25000);
        for (let i = 0; i < maxDraw; i++) {
            const s = clipped[i];
            const p1 = this.worldToScreen(s.x1, s.y1);
            const p2 = this.worldToScreen(s.x2, s.y2);
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
        }
        ctx.stroke();
        ctx.restore();
    }

    render(state) {
        this.ctx.clearRect(0, 0, this.width, this.height);
        this.drawGridAndAxes();

        if (state.mode === "bigdata") {
            this.drawBigData(state);
            this.drawWindow(state.window);
            return;
        }

        this.drawWindow(state.window);

        if (state.mode === "segments") {
            for (const seg of state.segments) {
                this.drawSegment(seg, "rgba(239, 68, 68, 0.45)", 1.5, true);
            }
            for (const clipped of state.clippedSegments) {
                this.drawSegment(clipped, "#10b981", 3, false);
            }
        } else if (state.mode === "polygon") {
            this.drawPolygons(
                state.polygons,
                "rgba(239, 68, 68, 0.65)",
                "rgba(239, 68, 68, 0.08)",
                1.75,
                true
            );
            this.drawPolygons(
                state.clippedPolygons,
                "#059669",
                "rgba(16, 185, 129, 0.26)",
                2.5,
                false
            );
        }
    }

    static drawLineChart(canvas, labels, seriesList, yLabel) {
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
        const ctx = canvas.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const w = rect.width;
        const h = rect.height;
        const pad = { top: 20, right: 20, bottom: 36, left: 52 };
        const plotW = w - pad.left - pad.right;
        const plotH = h - pad.top - pad.bottom;

        ctx.clearRect(0, 0, w, h);

        let maxY = 0;
        for (const s of seriesList) {
            for (const v of s.values) maxY = Math.max(maxY, v);
        }
        maxY = maxY > 0 ? maxY * 1.15 : 1;

        ctx.strokeStyle = "#e2e8f0";
        ctx.lineWidth = 1;
        ctx.fillStyle = "#64748b";
        ctx.font = "11px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";

        for (let i = 0; i <= 4; i++) {
            const val = (maxY * i) / 4;
            const y = pad.top + plotH - (val / maxY) * plotH;
            ctx.beginPath();
            ctx.moveTo(pad.left, y);
            ctx.lineTo(pad.left + plotW, y);
            ctx.stroke();
            ctx.fillText(val.toFixed(1), pad.left - 8, y);
        }

        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        labels.forEach((lbl, idx) => {
            const x = pad.left + (labels.length > 1 ? (idx / (labels.length - 1)) * plotW : plotW / 2);
            ctx.fillText(String(lbl), x, pad.top + plotH + 8);
        });

        seriesList.forEach(series => {
            ctx.strokeStyle = series.color;
            ctx.fillStyle = series.color;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            series.values.forEach((v, idx) => {
                const x = pad.left + (labels.length > 1 ? (idx / (labels.length - 1)) * plotW : plotW / 2);
                const y = pad.top + plotH - (v / maxY) * plotH;
                if (idx === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.stroke();

            series.values.forEach((v, idx) => {
                const x = pad.left + (labels.length > 1 ? (idx / (labels.length - 1)) * plotW : plotW / 2);
                const y = pad.top + plotH - (v / maxY) * plotH;
                ctx.beginPath();
                ctx.arc(x, y, 3.5, 0, Math.PI * 2);
                ctx.fill();
            });
        });

        let lx = pad.left + 8;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        seriesList.forEach(series => {
            ctx.fillStyle = series.color;
            ctx.fillRect(lx, 6, 10, 10);
            ctx.fillStyle = "#334155";
            ctx.fillText(series.name, lx + 14, 11);
            lx += ctx.measureText(series.name).width + 30;
        });

        ctx.save();
        ctx.fillStyle = "#64748b";
        ctx.translate(12, pad.top + plotH / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = "center";
        ctx.fillText(yLabel, 0, 0);
        ctx.restore();
    }
}