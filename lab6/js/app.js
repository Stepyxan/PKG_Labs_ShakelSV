(() => {
    const DEFAULT_CAMERA = {
        yaw: -0.58,
        pitch: 0.36,
        distance: 11.5
    };

    const state = {
        camera: { ...DEFAULT_CAMERA },
        options: {
            showAxes: true,
            showGrid: true,
            showVertices: true,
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

    const canvases = {
        view3d: document.getElementById("canvas-3d"),
        oxy: document.getElementById("canvas-oxy"),
        oxz: document.getElementById("canvas-oxz"),
        oyz: document.getElementById("canvas-oyz")
    };

    const matrixTable = document.getElementById("matrix-output");
    const modelStats = document.getElementById("model-stats");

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

    function updateScene() {
        const model = Geometry3D.getModel();
        modelStats.textContent = `Вершин: ${model.vertices.length} · Рёбер: ${model.edges.length}`;

        const matrix = Math3D.composeTransform(state.transform);
        const transformed = Math3D.transformVertices(matrix, model.vertices);

        renderMatrix(matrix);
        Renderer3D.render3DView(canvases.view3d, transformed, model.edges, state);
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

    function bindAxisInput(id, targetArray, index) {
        const el = document.getElementById(id);
        el.addEventListener("input", () => {
            const parsed = parseFloat(el.value);
            if (Number.isNaN(parsed)) return;
            targetArray[index] = parsed;
            updateScene();
        });
    }

    function initControls() {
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

        bindRangeAndNumber("scale-x", "scale-x-num", (v) => (state.transform.scale[0] = v));
        bindRangeAndNumber("scale-y", "scale-y-num", (v) => (state.transform.scale[1] = v));
        bindRangeAndNumber("scale-z", "scale-z-num", (v) => (state.transform.scale[2] = v));

        bindRangeAndNumber("trans-x", "trans-x-num", (v) => (state.transform.translate[0] = v));
        bindRangeAndNumber("trans-y", "trans-y-num", (v) => (state.transform.translate[1] = v));
        bindRangeAndNumber("trans-z", "trans-z-num", (v) => (state.transform.translate[2] = v));

        bindRangeAndNumber("rot-angle", "rot-angle-num", (v) => (state.transform.angle = v));

        bindAxisInput("axis-px", state.transform.axisPoint, 0);
        bindAxisInput("axis-py", state.transform.axisPoint, 1);
        bindAxisInput("axis-pz", state.transform.axisPoint, 2);

        bindAxisInput("axis-ux", state.transform.axisDir, 0);
        bindAxisInput("axis-uy", state.transform.axisDir, 1);
        bindAxisInput("axis-uz", state.transform.axisDir, 2);

        document.querySelectorAll(".btn-chip").forEach((btn) => {
            btn.addEventListener("click", () => {
                const coords = btn.dataset.axis.split(",").map(Number);
                state.transform.axisDir = coords;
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