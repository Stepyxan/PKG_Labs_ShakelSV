document.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById("sceneCanvas");
    const renderer = new SceneRenderer(canvas);

    const ui = {
        btnModeSegments: document.getElementById("btnModeSegments"),
        btnModePolygon: document.getElementById("btnModePolygon"),
        btnModeBigData: document.getElementById("btnModeBigData"),
        btnModeAnalytics: document.getElementById("btnModeAnalytics"),
        sectionStandardData: document.getElementById("sectionStandardData"),
        sectionBigDataControls: document.getElementById("sectionBigDataControls"),
        sectionAnalyticsControls: document.getElementById("sectionAnalyticsControls"),
        sectionWindowCoords: document.getElementById("sectionWindowCoords"),
        analyticsView: document.getElementById("analyticsView"),
        canvasToolbar: document.getElementById("canvasToolbar"),
        fileInput: document.getElementById("fileInput"),
        btnDownloadSample: document.getElementById("btnDownloadSample"),
        btnPresetBasic: document.getElementById("btnPresetBasic"),
        btnPresetCorner: document.getElementById("btnPresetCorner"),
        btnPresetConcave: document.getElementById("btnPresetConcave"),
        btnPresetHole: document.getElementById("btnPresetHole"),
        btnPresetRandom: document.getElementById("btnPresetRandom"),
        fileStatus: document.getElementById("fileStatus"),
        selectBigCount: document.getElementById("selectBigCount"),
        rangeTreeDepth: document.getElementById("rangeTreeDepth"),
        labelTreeDepth: document.getElementById("labelTreeDepth"),
        chkShowQuadtree: document.getElementById("chkShowQuadtree"),
        chkUseQuadtree: document.getElementById("chkUseQuadtree"),
        btnRebuildBigData: document.getElementById("btnRebuildBigData"),
        btnRunBenchmark: document.getElementById("btnRunBenchmark"),
        benchmarkStatus: document.getElementById("benchmarkStatus"),
        chartDepth: document.getElementById("chartDepth"),
        chartDensity: document.getElementById("chartDensity"),
        benchmarkTableContainer: document.getElementById("benchmarkTableContainer"),
        inputXmin: document.getElementById("inputXmin"),
        inputYmin: document.getElementById("inputYmin"),
        inputXmax: document.getElementById("inputXmax"),
        inputYmax: document.getElementById("inputYmax"),
        statsOutput: document.getElementById("statsOutput"),
        fpsBadge: document.getElementById("fpsBadge"),
        cursorCoords: document.getElementById("cursorCoords"),
        btnZoomIn: document.getElementById("btnZoomIn"),
        btnZoomOut: document.getElementById("btnZoomOut"),
        btnResetView: document.getElementById("btnResetView")
    };

    const state = {
        mode: "segments",
        window: { ...Geometry.PRESETS.basic.window },
        segments: Geometry.PRESETS.basic.segments.map(s => ({ ...s })),
        polygons: Geometry.PRESETS.basic.polygons.map(r => r.map(p => ({ ...p }))),
        clippedSegments: [],
        clippedPolygons: [],
        opStats: {
            lb: { mul: 0, div: 0 },
            sc: { mul: 0, div: 0 }
        },
        bigData: {
            count: 500000,
            maxDepth: 7,
            showQuadtree: true,
            useQuadtree: true,
            store: null,
            tree: null,
            clipped: [],
            buildTimeMs: 0,
            queryTimeMs: 0,
            queryStats: { visitedNodes: 0, testedSegments: 0, aabbRejected: 0 }
        }
    };

    const interaction = {
        mode: null,
        startScreenX: 0,
        startScreenY: 0,
        startOffsetX: 0,
        startOffsetY: 0,
        startWindow: null
    };

    let lastFrameTime = performance.now();
    let frameCount = 0;

    function tickFps() {
        frameCount++;
        const now = performance.now();
        if (now - lastFrameTime >= 500) {
            const fps = Math.round((frameCount * 1000) / (now - lastFrameTime));
            ui.fpsBadge.textContent = `${fps} FPS`;
            frameCount = 0;
            lastFrameTime = now;
        }
        requestAnimationFrame(tickFps);
    }
    requestAnimationFrame(tickFps);

    function syncWindowInputs() {
        ui.inputXmin.value = +state.window.xmin.toFixed(2);
        ui.inputYmin.value = +state.window.ymin.toFixed(2);
        ui.inputXmax.value = +state.window.xmax.toFixed(2);
        ui.inputYmax.value = +state.window.ymax.toFixed(2);
    }

    function updateStats() {
        if (state.mode === "segments") {
            const total = state.segments.length;
            const visible = state.clippedSegments.length;
            const { lb, sc } = state.opStats;
            ui.statsOutput.innerHTML = `
                <div class="stats-row"><span>Всего / Видимых:</span><strong>${total} / ${visible}</strong></div>
                <div class="stats-divider"></div>
                <div class="stats-row"><span>Лианг–Барски (× / ÷):</span><strong>${lb.mul} / ${lb.div}</strong></div>
                <div class="stats-row"><span>Сазерленд–Коэн (× / ÷):</span><strong>${sc.mul} / ${sc.div}</strong></div>
            `;
        } else if (state.mode === "polygon") {
            const totalVerts = state.clippedPolygons.reduce((acc, r) => acc + r.length, 0);
            ui.statsOutput.innerHTML = `
                <div class="stats-row"><span>Алгоритм:</span><strong>Уайлера–Атертона</strong></div>
                <div class="stats-row"><span>Исходных контуров:</span><strong>${state.polygons.length}</strong></div>
                <div class="stats-row"><span>Контуров на выходе:</span><strong>${state.clippedPolygons.length}</strong></div>
                <div class="stats-row"><span>Вершин после отсечения:</span><strong>${totalVerts}</strong></div>
            `;
        } else if (state.mode === "bigdata") {
            const bd = state.bigData;
            ui.statsOutput.innerHTML = `
                <div class="stats-row"><span>Всего отрезков:</span><strong>${bd.count.toLocaleString("ru-RU")}</strong></div>
                <div class="stats-row"><span>Сборка Quadtree:</span><strong>${bd.buildTimeMs.toFixed(1)} мс</strong></div>
                <div class="stats-row"><span>Время отсечения:</span><strong>${bd.queryTimeMs.toFixed(2)} мс</strong></div>
                <div class="stats-row"><span>Видимых в окне:</span><strong>${bd.clipped.length.toLocaleString("ru-RU")}</strong></div>
                <div class="stats-row"><span>Проверено / AABB отбр.:</span><strong>${bd.queryStats.testedSegments} / ${bd.queryStats.aabbRejected}</strong></div>
            `;
        } else {
            ui.statsOutput.innerHTML = `
                <div class="stats-row"><span>Режим:</span><strong>Аналитика</strong></div>
                <div class="stats-row"><span>Точность ε:</span><strong>10⁻⁷</strong></div>
            `;
        }
    }

    function buildBigDataIndex() {
        const count = parseInt(ui.selectBigCount.value, 10);
        const depth = parseInt(ui.rangeTreeDepth.value, 10);
        state.bigData.count = count;
        state.bigData.maxDepth = depth;

        const t0 = performance.now();
        state.bigData.store = new Spatial.SegmentStore(count, 100);
        state.bigData.tree = new Spatial.Quadtree(state.bigData.store, depth, 64);
        state.bigData.buildTimeMs = performance.now() - t0;

        state.window = { xmin: -18, ymin: -14, xmax: 18, ymax: 14 };
        renderer.resetView(3.2);
        syncWindowInputs();
        recomputeAndRender();
    }

    function recomputeAndRender() {
        if (state.mode === "segments") {
            const lbStats = { mul: 0, div: 0 };
            const scStats = { mul: 0, div: 0 };
            const visible = [];

            for (const seg of state.segments) {
                const resLB = Clipping.liangBarsky(seg, state.window, lbStats);
                Clipping.sutherlandCohen(seg, state.window, scStats);
                if (resLB) visible.push(resLB);
            }
            state.clippedSegments = visible;
            state.opStats = { lb: lbStats, sc: scStats };
        } else if (state.mode === "polygon") {
            state.clippedPolygons = Clipping.weilerAtherton(state.polygons, state.window);
        } else if (state.mode === "bigdata") {
            if (!state.bigData.store) {
                buildBigDataIndex();
                return;
            }
            const out = [];
            const t0 = performance.now();
            const qStats = state.bigData.useQuadtree
                ? state.bigData.tree.queryClip(state.window, out)
                : Spatial.bruteForceClip(state.bigData.store, state.window, out);
            state.bigData.queryTimeMs = performance.now() - t0;
            state.bigData.clipped = out;
            state.bigData.queryStats = qStats;
        }

        updateStats();
        if (state.mode !== "analytics") {
            renderer.render(state);
        }
    }

    function setMode(mode) {
        state.mode = mode;
        ui.btnModeSegments.classList.toggle("active", mode === "segments");
        ui.btnModePolygon.classList.toggle("active", mode === "polygon");
        ui.btnModeBigData.classList.toggle("active", mode === "bigdata");
        ui.btnModeAnalytics.classList.toggle("active", mode === "analytics");

        ui.sectionStandardData.classList.toggle("hidden", mode !== "segments" && mode !== "polygon");
        ui.sectionBigDataControls.classList.toggle("hidden", mode !== "bigdata");
        ui.sectionAnalyticsControls.classList.toggle("hidden", mode !== "analytics");
        ui.sectionWindowCoords.classList.toggle("hidden", mode === "analytics");
        ui.analyticsView.classList.toggle("hidden", mode !== "analytics");
        ui.canvasToolbar.classList.toggle("hidden", mode === "analytics");

        if (mode === "bigdata" && !state.bigData.store) {
            buildBigDataIndex();
            return;
        }
        if (mode === "segments" || mode === "polygon") {
            if (Math.abs(state.window.xmax - state.window.xmin) > 25) {
                state.window = { ...Geometry.PRESETS.basic.window };
                renderer.resetView(45);
                syncWindowInputs();
            }
        }
        recomputeAndRender();
    }

    function runBenchmark() {
        ui.benchmarkStatus.textContent = "Выполняется замер...";
        setTimeout(() => {
            const win = { xmin: -15, ymin: -12, xmax: 15, ymax: 12 };
            const store500k = new Spatial.SegmentStore(500000, 100);

            const depths = [2, 4, 6, 8, 10];
            const depthTimes = [];
            const depthRows = [];

            for (const d of depths) {
                const tb0 = performance.now();
                const tree = new Spatial.Quadtree(store500k, d, 64);
                const buildMs = performance.now() - tb0;

                const out = [];
                const tq0 = performance.now();
                for (let r = 0; r < 5; r++) {
                    out.length = 0;
                    tree.queryClip(win, out);
                }
                const queryMs = (performance.now() - tq0) / 5;
                depthTimes.push(queryMs);
                depthRows.push({ depth: d, buildMs, queryMs, nodes: tree.nodeCount });
            }

            const counts = [100000, 200000, 300000, 400000, 500000];
            const qtTimes = [];
            const bfTimes = [];

            for (const cnt of counts) {
                const st = cnt === 500000 ? store500k : new Spatial.SegmentStore(cnt, 100);
                const tree = new Spatial.Quadtree(st, 7, 64);

                const out1 = [];
                const t1 = performance.now();
                tree.queryClip(win, out1);
                qtTimes.push(performance.now() - t1);

                const out2 = [];
                const t2 = performance.now();
                Spatial.bruteForceClip(st, win, out2);
                bfTimes.push(performance.now() - t2);
            }

            SceneRenderer.drawLineChart(
                ui.chartDepth,
                depths,
                [{ name: "Quadtree + AABB (мс)", color: "#2563eb", values: depthTimes }],
                "Время (мс)"
            );

            SceneRenderer.drawLineChart(
                ui.chartDensity,
                counts.map(c => `${c / 1000}k`),
                [
                    { name: "Полный перебор O(N)", color: "#ef4444", values: bfTimes },
                    { name: "Quadtree O(log N)", color: "#10b981", values: qtTimes }
                ],
                "Время (мс)"
            );

            ui.benchmarkTableContainer.innerHTML = `
                <table class="bench-table">
                    <thead>
                        <tr>
                            <th>Глубина Quadtree</th>
                            <th>Узлов в дереве</th>
                            <th>Сборка индекса (мс)</th>
                            <th>Отсечение 500k (мс)</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${depthRows.map(r => `
                            <tr>
                                <td>${r.depth}</td>
                                <td>${r.nodes.toLocaleString("ru-RU")}</td>
                                <td>${r.buildMs.toFixed(1)}</td>
                                <td><strong>${r.queryMs.toFixed(2)}</strong></td>
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            `;
            ui.benchmarkStatus.textContent = "Бенчмарк завершён";
        }, 30);
    }

    ui.btnModeSegments.addEventListener("click", () => setMode("segments"));
    ui.btnModePolygon.addEventListener("click", () => setMode("polygon"));
    ui.btnModeBigData.addEventListener("click", () => setMode("bigdata"));
    ui.btnModeAnalytics.addEventListener("click", () => setMode("analytics"));

    ui.rangeTreeDepth.addEventListener("input", () => {
        ui.labelTreeDepth.textContent = ui.rangeTreeDepth.value;
    });
    ui.chkShowQuadtree.addEventListener("change", () => {
        state.bigData.showQuadtree = ui.chkShowQuadtree.checked;
        renderer.render(state);
    });
    ui.chkUseQuadtree.addEventListener("change", () => {
        state.bigData.useQuadtree = ui.chkUseQuadtree.checked;
        recomputeAndRender();
    });
    ui.btnRebuildBigData.addEventListener("click", buildBigDataIndex);
    ui.btnRunBenchmark.addEventListener("click", runBenchmark);

    [ui.inputXmin, ui.inputYmin, ui.inputXmax, ui.inputYmax].forEach(input => {
        input.addEventListener("input", () => {
            const xmin = parseFloat(ui.inputXmin.value);
            const ymin = parseFloat(ui.inputYmin.value);
            const xmax = parseFloat(ui.inputXmax.value);
            const ymax = parseFloat(ui.inputYmax.value);
            if ([xmin, ymin, xmax, ymax].some(Number.isNaN)) return;
            state.window = Geometry.normalizeWindow(xmin, ymin, xmax, ymax);
            recomputeAndRender();
        });
    });

    ui.btnPresetBasic.addEventListener("click", () => {
        state.window = { ...Geometry.PRESETS.basic.window };
        state.segments = Geometry.PRESETS.basic.segments.map(s => ({ ...s }));
        state.polygons = Geometry.PRESETS.basic.polygons.map(r => r.map(p => ({ ...p })));
        ui.fileStatus.textContent = "Загружен базовый набор";
        syncWindowInputs();
        recomputeAndRender();
    });

    ui.btnPresetCorner.addEventListener("click", () => {
        state.window = { ...Geometry.PRESETS.corner.window };
        state.segments = Geometry.PRESETS.corner.segments.map(s => ({ ...s }));
        state.polygons = Geometry.PRESETS.corner.polygons.map(r => r.map(p => ({ ...p })));
        ui.fileStatus.textContent = "Загружены вырожденные случаи";
        syncWindowInputs();
        recomputeAndRender();
    });

    ui.btnPresetConcave.addEventListener("click", () => {
        state.window = { ...Geometry.PRESETS.concave.window };
        state.polygons = Geometry.PRESETS.concave.polygons.map(r => r.map(p => ({ ...p })));
        ui.fileStatus.textContent = "Вогнутый многоугольник (распад на части)";
        setMode("polygon");
        syncWindowInputs();
    });

    ui.btnPresetHole.addEventListener("click", () => {
        state.window = { ...Geometry.PRESETS.hole.window };
        state.polygons = Geometry.PRESETS.hole.polygons.map(r => r.map(p => ({ ...p })));
        ui.fileStatus.textContent = "Многоугольник с внутренней дырой";
        setMode("polygon");
        syncWindowInputs();
    });

    ui.btnPresetRandom.addEventListener("click", () => {
        if (state.mode === "segments") {
            state.segments = Geometry.generateRandomSegments(16);
            ui.fileStatus.textContent = "Сгенерированы случайные отрезки";
        } else {
            state.polygons = Geometry.generateRandomConcavePolygon(10);
            ui.fileStatus.textContent = "Сгенерирован случайный вогнутый многоугольник";
        }
        recomputeAndRender();
    });

    ui.fileInput.addEventListener("change", event => {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = e => {
            try {
                const parsed = Geometry.parseInputFile(e.target.result);
                state.window = parsed.window;
                if (parsed.mode === "segments") {
                    state.segments = parsed.segments;
                    setMode("segments");
                } else {
                    state.polygons = parsed.polygons;
                    setMode("polygon");
                }
                syncWindowInputs();
                ui.fileStatus.textContent = `Файл загружен: ${file.name}`;
            } catch (err) {
                ui.fileStatus.textContent = `Ошибка: ${err.message}`;
            }
        };
        reader.readAsText(file);
        ui.fileInput.value = "";
    });

    ui.btnDownloadSample.addEventListener("click", () => {
        const lines = [];
        if (state.mode === "segments") {
            lines.push(String(state.segments.length));
            for (const s of state.segments) lines.push(`${s.x1} ${s.y1} ${s.x2} ${s.y2}`);
        } else {
            const ring = state.polygons[0] || [];
            lines.push(String(ring.length));
            for (const p of ring) lines.push(`${p.x} ${p.y}`);
        }
        lines.push(`${state.window.xmin} ${state.window.ymin} ${state.window.xmax} ${state.window.ymax}`);
        const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = state.mode === "segments" ? "sample_segments.txt" : "sample_polygon.txt";
        link.click();
        URL.revokeObjectURL(url);
    });

    function isInsideWindow(wx, wy, win) {
        return wx >= win.xmin && wx <= win.xmax && wy >= win.ymin && wy <= win.ymax;
    }

    canvas.addEventListener("mousedown", e => {
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const world = renderer.screenToWorld(sx, sy);

        interaction.startScreenX = sx;
        interaction.startScreenY = sy;

        if (isInsideWindow(world.x, world.y, state.window)) {
            interaction.mode = "window";
            interaction.startWindow = { ...state.window };
        } else {
            interaction.mode = "pan";
            interaction.startOffsetX = renderer.offsetX;
            interaction.startOffsetY = renderer.offsetY;
        }
    });

    window.addEventListener("mousemove", e => {
        if (state.mode === "analytics") return;
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const world = renderer.screenToWorld(sx, sy);
        ui.cursorCoords.textContent = `X: ${world.x.toFixed(2)}, Y: ${world.y.toFixed(2)}`;

        if (!interaction.mode) {
            canvas.style.cursor = isInsideWindow(world.x, world.y, state.window) ? "move" : "grab";
            return;
        }

        const dxScreen = sx - interaction.startScreenX;
        const dyScreen = sy - interaction.startScreenY;

        if (interaction.mode === "pan") {
            renderer.offsetX = interaction.startOffsetX + dxScreen;
            renderer.offsetY = interaction.startOffsetY + dyScreen;
            renderer.render(state);
        } else if (interaction.mode === "window") {
            const dxWorld = dxScreen / renderer.scale;
            const dyWorld = -dyScreen / renderer.scale;
            state.window = {
                xmin: interaction.startWindow.xmin + dxWorld,
                xmax: interaction.startWindow.xmax + dxWorld,
                ymin: interaction.startWindow.ymin + dyWorld,
                ymax: interaction.startWindow.ymax + dyWorld
            };
            syncWindowInputs();
            recomputeAndRender();
        }
    });

    window.addEventListener("mouseup", () => {
        interaction.mode = null;
    });

    canvas.addEventListener("wheel", e => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const before = renderer.screenToWorld(sx, sy);

        const zoomFactor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        renderer.scale = Math.min(Math.max(renderer.scale * zoomFactor, 1), 400);

        const after = renderer.screenToWorld(sx, sy);
        renderer.offsetX += (after.x - before.x) * renderer.scale;
        renderer.offsetY -= (after.y - before.y) * renderer.scale;
        renderer.render(state);
    }, { passive: false });

    ui.btnZoomIn.addEventListener("click", () => {
        renderer.scale = Math.min(renderer.scale * 1.25, 400);
        renderer.render(state);
    });

    ui.btnZoomOut.addEventListener("click", () => {
        renderer.scale = Math.max(renderer.scale / 1.25, 1);
        renderer.render(state);
    });

    ui.btnResetView.addEventListener("click", () => {
        renderer.resetView(state.mode === "bigdata" ? 3.2 : 45);
        renderer.render(state);
    });

    window.addEventListener("resize", () => {
        renderer.resize();
        if (state.mode !== "analytics") renderer.render(state);
    });

    syncWindowInputs();
    recomputeAndRender();
});