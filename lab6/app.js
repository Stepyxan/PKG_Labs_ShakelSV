(() => {
    const DEFAULT_CAMERA = {
        yaw: -0.58,
        pitch: 0.36,
        distance: 9.5
    };

    const state = {
        modelId: "letter-sh",
        seed: 1042,
        camera: { ...DEFAULT_CAMERA },
        light: [4, 6, 5],
        options: {
            showSolid: true,
            showCulling: true,
            showAxes: true,
            showGrid: true,
            showVertices: false,
            showRotAxis: true
        },
        transform: {
            scale: [1, 1, 1],
            translate: [0, 0, 0],
            axisPoint: [0, 0, 0],
            axisDir: [0, 1, 0],
            angle: 0
        }
    };

    const modelsCache = {
        "letter-sh": Geometry3D.createLetterShModel(),
        "seed-part": Geometry3D.createSeedPartModel(state.seed)
    };

    const canvases = {
        view3d: document.getElementById("canvas-3d"),
        oxy: document.getElementById("canvas-oxy"),
        oxz: document.getElementById("canvas-oxz"),
        oyz: document.getElementById("canvas-oyz")
    };

    const matrixTable = document.getElementById("matrix-output");
    const viewportTitle = document.getElementById("viewport-title");
    const seedControls = document.getElementById("seed-controls");
    const lightSection = document.getElementById("light-section");
    const wrapToggleSolid = document.getElementById("wrap-toggle-solid");
    const wrapToggleCulling = document.getElementById("wrap-toggle-culling");
    const specPanel = document.getElementById("spec-panel");

    function formatNumber(val) {
        const cleaned = Math.abs(val) < 1e-6 ? 0 : val;
        return cleaned.toFixed(3);
    }

    function renderMatrix(matrix) {
        matrixTable.innerHTML = matrix
            .map(
                (row) =>
                    `<tr>${row.map((cell) => `<td>${formatNumber(cell)}</td>`).join("")}</tr>`
            )
            .join("");
    }

    function renderSpecPanel(model, diag) {
        const lines = [];
        if (model.id === "seed-part" && model.params) {
            const p = model.params;
            lines.push(`<div class="spec-title">${model.name}</div>`);
            lines.push(`<div class="spec-row"><span>Seed:</span><b>${p.seed}</b></div>`);
            lines.push(`<div class="spec-row"><span>Зубцов:</span><b>${p.teeth}</b></div>`);
            lines.push(`<div class="spec-row"><span>Сторон отверстия:</span><b>${p.holeSides}</b></div>`);
            lines.push(`<div class="spec-row"><span>Высота:</span><b>${p.height.toFixed(2)}</b></div>`);
            lines.push(`<div class="spec-row"><span>Скручивание:</span><b>${p.twistRad.toFixed(2)} рад</b></div>`);
            lines.push(`<div class="spec-row"><span>Сужение:</span><b>${p.taper.toFixed(2)}</b></div>`);
            lines.push(`<div class="spec-divider"></div>`);
        } else {
            lines.push(`<div class="spec-title">${model.name}</div>`);
        }

        lines.push(`<div class="spec-row"><span>Вершин:</span><b>${diag.vCount}</b></div>`);
        lines.push(`<div class="spec-row"><span>Рёбер:</span><b>${diag.eCount}</b></div>`);
        if (model.id === "seed-part") {
            const eulerOk = diag.euler === diag.expectedEuler;
            lines.push(`<div class="spec-row"><span>Треугольников:</span><b>${diag.fCount}</b></div>`);
            lines.push(`<div class="spec-row"><span>Эйлерова характеристика:</span><b class="${eulerOk ? "ok" : "warn"}">${diag.euler}</b></div>`);
            lines.push(`<div class="spec-row"><span>Площадь:</span><b>${diag.surfaceArea.toFixed(2)}</b></div>`);
            lines.push(`<div class="spec-row"><span>Объём:</span><b>${diag.volume.toFixed(2)}</b></div>`);
        }
        lines.push(`<div class="spec-row"><span>Центр масс:</span><b>(${diag.centerOfMass.map((v) => v.toFixed(2)).join(", ")})</b></div>`);

        specPanel.innerHTML = lines.join("");
    }

    function syncModelVisibility() {
        const isSeed = state.modelId === "seed-part";
        seedControls.classList.toggle("is-hidden", !isSeed);
        lightSection.classList.toggle("is-hidden", !isSeed);
        wrapToggleSolid.classList.toggle("is-hidden", !isSeed);
        wrapToggleCulling.classList.toggle("is-hidden", !isSeed);
    }

    function updateScene() {
        syncModelVisibility();

        const model = modelsCache[state.modelId];
        viewportTitle.textContent = model.viewportTitle;

        const matrix = Math3D.composeTransform(state.transform);
        const transformed = Math3D.transformVertices(matrix, model.vertices);
        const diag = Geometry3D.computeDiagnostics(model, transformed);

        renderSpecPanel(model, diag);
        renderMatrix(matrix);
        Renderer3D.render3DView(canvases.view3d, transformed, model.edges, model.triangles, matrix, state);
        Renderer3D.renderOrthoView(canvases.oxy, transformed, model.edges, "Oxy", state);
        Renderer3D.renderOrthoView(canvases.oxz, transformed, model.edges, "Oxz", state);
        Renderer3D.renderOrthoView(canvases.oyz, transformed, model.edges, "Oyz", state);
    }

    function bindRangeAndNumber(rangeId, numId, onChange) {
        const rangeEl = document.getElementById(rangeId);
        const numEl = document.getElementById(numId);

        const sync = (source, target) => {
            const parsed = parseFloat(source.value);
            if (Number.isNaN(parsed)) return;
            target.value = parsed;
            onChange(parsed);
            updateScene();
        };

        rangeEl.addEventListener("input", () => sync(rangeEl, numEl));
        numEl.addEventListener("input", () => sync(numEl, rangeEl));
    }

    function bindVec3Inputs(ids, targetArr) {
        ids.forEach((id, idx) => {
            const el = document.getElementById(id);
            el.addEventListener("input", () => {
                const parsed = parseFloat(el.value);
                if (Number.isNaN(parsed)) return;
                targetArr[idx] = parsed;
                updateScene();
            });
        });
    }

    function initModelAndSeedControls() {
        const buttons = document.querySelectorAll(".model-btn");
        buttons.forEach((btn) => {
            btn.addEventListener("click", () => {
                const nextModel = btn.dataset.model;
                if (!nextModel || nextModel === state.modelId) return;
                state.modelId = nextModel;
                buttons.forEach((b) => b.classList.toggle("is-active", b === btn));
                updateScene();
            });
        });

        const seedInput = document.getElementById("seed-input");
        const generateBtn = document.getElementById("btn-generate");

        const generateAction = () => {
            const parsedSeed = parseInt(seedInput.value, 10);
            state.seed = Number.isNaN(parsedSeed) ? 0 : parsedSeed;
            seedInput.value = state.seed;
            modelsCache["seed-part"] = Geometry3D.createSeedPartModel(state.seed);
            updateScene();
        };

        generateBtn.addEventListener("click", generateAction);
        seedInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") generateAction();
        });
    }

    function initControls() {
        initModelAndSeedControls();

        document.getElementById("toggle-solid").addEventListener("change", (e) => {
            state.options.showSolid = e.target.checked;
            updateScene();
        });
        document.getElementById("toggle-culling").addEventListener("change", (e) => {
            state.options.showCulling = e.target.checked;
            updateScene();
        });
        document.getElementById("toggle-axes").addEventListener("change", (e) => {
            state.options.showAxes = e.target.checked;
            updateScene();
        });
        document.getElementById("toggle-grid").addEventListener("change", (e) => {
            state.options.showGrid = e.target.checked;
            updateScene();
        });
        document.getElementById("toggle-vertices").addEventListener("change", (e) => {
            state.options.showVertices = e.target.checked;
            updateScene();
        });
        document.getElementById("toggle-rot-axis").addEventListener("change", (e) => {
            state.options.showRotAxis = e.target.checked;
            updateScene();
        });

        bindVec3Inputs(["light-x", "light-y", "light-z"], state.light);

        bindRangeAndNumber("scale-x", "scale-x-num", (v) => (state.transform.scale[0] = v));
        bindRangeAndNumber("scale-y", "scale-y-num", (v) => (state.transform.scale[1] = v));
        bindRangeAndNumber("scale-z", "scale-z-num", (v) => (state.transform.scale[2] = v));

        bindRangeAndNumber("trans-x", "trans-x-num", (v) => (state.transform.translate[0] = v));
        bindRangeAndNumber("trans-y", "trans-y-num", (v) => (state.transform.translate[1] = v));
        bindRangeAndNumber("trans-z", "trans-z-num", (v) => (state.transform.translate[2] = v));

        bindRangeAndNumber("rot-angle", "rot-angle-num", (v) => (state.transform.angle = v));

        bindVec3Inputs(["axis-px", "axis-py", "axis-pz"], state.transform.axisPoint);
        bindVec3Inputs(["axis-ux", "axis-uy", "axis-uz"], state.transform.axisDir);

        document.querySelectorAll(".btn-chip[data-axis]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const coords = btn.dataset.axis.split(",").map(Number);
                state.transform.axisDir = [...coords];
                document.getElementById("axis-ux").value = coords[0];
                document.getElementById("axis-uy").value = coords[1];
                document.getElementById("axis-uz").value = coords[2];
                updateScene();
            });
        });

        document.getElementById("reset-transform").addEventListener("click", () => {
            state.transform = {
                scale: [1, 1, 1],
                translate: [0, 0, 0],
                axisPoint: [0, 0, 0],
                axisDir: [0, 1, 0],
                angle: 0
            };

            const defaults = {
                "scale-x": 1, "scale-x-num": 1,
                "scale-y": 1, "scale-y-num": 1,
                "scale-z": 1, "scale-z-num": 1,
                "trans-x": 0, "trans-x-num": 0,
                "trans-y": 0, "trans-y-num": 0,
                "trans-z": 0, "trans-z-num": 0,
                "axis-px": 0, "axis-py": 0, "axis-pz": 0,
                "axis-ux": 0, "axis-uy": 1, "axis-uz": 0,
                "rot-angle": 0, "rot-angle-num": 0
            };

            for (const [id, val] of Object.entries(defaults)) {
                document.getElementById(id).value = val;
            }
            updateScene();
        });

        document.getElementById("reset-camera").addEventListener("click", () => {
            state.camera = { ...DEFAULT_CAMERA };
            updateScene();
        });
    }

    function initCameraInteraction() {
        let dragging = false;
        let lastX = 0;
        let lastY = 0;

        canvases.view3d.addEventListener("mousedown", (e) => {
            dragging = true;
            lastX = e.clientX;
            lastY = e.clientY;
        });

        window.addEventListener("mousemove", (e) => {
            if (!dragging) return;
            const dx = e.clientX - lastX;
            const dy = e.clientY - lastY;
            lastX = e.clientX;
            lastY = e.clientY;

            state.camera.yaw -= dx * 0.008;
            state.camera.pitch = Math.max(
                -Math.PI / 2 + 0.05,
                Math.min(Math.PI / 2 - 0.05, state.camera.pitch + dy * 0.008)
            );
            updateScene();
        });

        window.addEventListener("mouseup", () => {
            dragging = false;
        });

        canvases.view3d.addEventListener(
            "wheel",
            (e) => {
                e.preventDefault();
                const delta = e.deltaY * 0.01;
                state.camera.distance = Math.max(4, Math.min(28, state.camera.distance + delta));
                updateScene();
            },
            { passive: false }
        );
    }

    initControls();
    initCameraInteraction();
    window.addEventListener("resize", updateScene);
    updateScene();
})();