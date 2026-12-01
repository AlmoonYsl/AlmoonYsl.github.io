(() => {
  "use strict";

  const flowSvg = document.getElementById("token-flow");
  const pauseButton = document.getElementById("flow-pause");
  let flowPaused = false;

  const setFlowPaused = (paused) => {
    if (!flowSvg || !pauseButton) return;
    flowPaused = paused;
    flowSvg.classList.toggle("is-paused", paused);
    if (typeof flowSvg.pauseAnimations === "function") {
      if (paused) flowSvg.pauseAnimations();
      else flowSvg.unpauseAnimations();
    }
    pauseButton.setAttribute("aria-pressed", String(paused));
    pauseButton.setAttribute("aria-label", paused ? "Resume token flow animation" : "Pause token flow animation");
    const label = pauseButton.querySelector("span");
    if (label) label.textContent = paused ? "Play" : "Pause";
  };

  if (flowSvg && pauseButton) {
    pauseButton.addEventListener("click", () => setFlowPaused(!flowPaused));
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    setFlowPaused(motionPreference.matches);
    motionPreference.addEventListener("change", (event) => setFlowPaused(event.matches));
  }

  const SVG_NS = "http://www.w3.org/2000/svg";
  const radarSvg = document.getElementById("radar-chart");
  const radarLegend = document.getElementById("radar-legend");
  const radarTooltip = document.getElementById("radar-tooltip");
  const radarWrap = radarSvg ? radarSvg.closest(".radar-wrap") : null;

  const makeSvg = (tag, attributes = {}, text = null) => {
    const element = document.createElementNS(SVG_NS, tag);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
    if (text !== null) element.textContent = text;
    return element;
  };

  if (radarSvg && radarLegend && radarTooltip && radarWrap) {
    const axes = ["Multimodal", "Spatial", "Robotic", "Segmentation", "Depth"];
    const methods = [
      { name: "SigLIP2", color: "#C04F15", values: [59.3, 45.7, 80.3, 56.1, 67.9] },
      { name: "DINOv3", color: "#D86ECC", values: [54.4, 48.6, 82.4, 67.0, 84.8] },
      { name: "WebSSL", color: "#46B1E1", values: [49.6, 46.8, 76.3, 59.7, 85.1] },
      { name: "SdLIP", color: "#3B7D23", values: [59.0, 53.6, 85.3, 67.8, 85.3] },
    ];

    const center = { x: 320, y: 280 };
    const radius = 205;
    const labelRadius = 250;
    const radialMinima = [40, 40, 70, 50, 60];
    const axisMaxima = axes.map((_, axisIndex) => Math.max(...methods.map((method) => method.values[axisIndex])));
    const visibleMethods = new Set(methods.map((method) => method.name));
    const seriesGroups = new Map();
    const legendButtons = new Map();

    const pointAtRatio = (index, ratio) => {
      const angle = (-90 + index * 72) * (Math.PI / 180);
      const distance = radius * ratio;
      return {
        x: center.x + Math.cos(angle) * distance,
        y: center.y + Math.sin(angle) * distance,
      };
    };

    const pointAt = (index, value) => pointAtRatio(index, (value - radialMinima[index]) / (axisMaxima[index] - radialMinima[index]));
    const pointsString = (values) => values.map((value, index) => {
      const point = pointAt(index, value);
      return `${point.x.toFixed(2)},${point.y.toFixed(2)}`;
    }).join(" ");
    const gridPoints = (ratio) => axes.map((_, index) => {
      const point = pointAtRatio(index, ratio);
      return `${point.x.toFixed(2)},${point.y.toFixed(2)}`;
    }).join(" ");

    const gridLayer = makeSvg("g", { "aria-hidden": "true" });
    [0.2, 0.4, 0.6, 0.8, 1].forEach((ring) => {
      gridLayer.appendChild(makeSvg("polygon", {
        points: gridPoints(ring),
        class: ring === 1 ? "radar-grid radar-grid-outer" : "radar-grid",
      }));
    });

    axes.forEach((axis, index) => {
      const outer = pointAtRatio(index, 1);
      gridLayer.appendChild(makeSvg("line", {
        x1: center.x,
        y1: center.y,
        x2: outer.x,
        y2: outer.y,
        class: "radar-axis",
      }));

      const angle = (-90 + index * 72) * (Math.PI / 180);
      const labelX = center.x + Math.cos(angle) * labelRadius;
      const labelY = center.y + Math.sin(angle) * labelRadius;
      const horizontal = Math.cos(angle);
      const anchor = horizontal > 0.3 ? "start" : horizontal < -0.3 ? "end" : "middle";
      gridLayer.appendChild(makeSvg("text", {
        x: labelX,
        y: labelY,
        class: "radar-axis-label",
        "text-anchor": anchor,
        "dominant-baseline": "middle",
      }, axis));
    });
    radarSvg.appendChild(gridLayer);

    const positionTooltip = (point) => {
      const pointRect = point.getBoundingClientRect();
      const wrapRect = radarWrap.getBoundingClientRect();
      const rawX = pointRect.left - wrapRect.left + pointRect.width / 2;
      const x = Math.max(74, Math.min(rawX, wrapRect.width - 74));
      const y = pointRect.top - wrapRect.top - 5;
      radarTooltip.style.left = `${x}px`;
      radarTooltip.style.top = `${y}px`;
    };

    const showTooltip = (point, method, axis, value) => {
      radarTooltip.innerHTML = `<strong>${method.name} · ${value.toFixed(1)}</strong><span>${axis}</span>`;
      radarTooltip.hidden = false;
      positionTooltip(point);
    };

    const hideTooltip = () => {
      radarTooltip.hidden = true;
    };

    const highlightMethod = (name = null) => {
      seriesGroups.forEach((group, methodName) => {
        group.classList.toggle("is-dimmed", Boolean(name && name !== methodName));
      });
      legendButtons.forEach((button, methodName) => {
        button.classList.toggle("is-highlighted", name === methodName);
      });
    };

    methods.forEach((method, methodIndex) => {
      const group = makeSvg("g", {
        class: "radar-series",
        "data-method": method.name,
      });
      group.style.animationDelay = `${methodIndex * 90}ms`;

      const isSdLIP = method.name === "SdLIP";
      const polygon = makeSvg("polygon", {
        points: pointsString(method.values),
        class: "radar-area",
        fill: "none",
        stroke: method.color,
      });
      polygon.addEventListener("pointerenter", () => highlightMethod(method.name));
      polygon.addEventListener("pointerleave", () => highlightMethod());
      group.appendChild(polygon);

      method.values.forEach((value, axisIndex) => {
        const coordinates = pointAt(axisIndex, value);
        const point = makeSvg("circle", {
          cx: coordinates.x,
          cy: coordinates.y,
          r: isSdLIP ? 4.8 : 4.1,
          class: "radar-point",
          fill: method.color,
          tabindex: 0,
          focusable: "true",
          role: "img",
          "aria-label": `${method.name}, ${axes[axisIndex]}: ${value.toFixed(1)}`,
        });
        const activate = () => {
          highlightMethod(method.name);
          showTooltip(point, method, axes[axisIndex], value);
        };
        const deactivate = () => {
          highlightMethod();
          hideTooltip();
        };
        point.addEventListener("pointerenter", activate);
        point.addEventListener("pointerleave", deactivate);
        point.addEventListener("focus", activate);
        point.addEventListener("blur", deactivate);
        group.appendChild(point);

        const angle = (-90 + axisIndex * 72) * (Math.PI / 180);
        let radialOffset = 14;
        let tangentOffset = (methodIndex - 1.5) * 12;
        if (method.name === "DINOv3" && (axisIndex === 3 || axisIndex === 4)) {
          radialOffset = -24;
          tangentOffset = -18;
        }
        const labelX = coordinates.x + Math.cos(angle) * radialOffset - Math.sin(angle) * tangentOffset;
        const labelY = coordinates.y + Math.sin(angle) * radialOffset + Math.cos(angle) * tangentOffset;
        group.appendChild(makeSvg("text", {
          x: labelX,
          y: labelY,
          class: "radar-value-label",
          fill: method.color,
          "text-anchor": "middle",
          "dominant-baseline": "middle",
        }, value.toFixed(1)));
      });

      radarSvg.appendChild(group);
      seriesGroups.set(method.name, group);

      const legendButton = document.createElement("button");
      legendButton.type = "button";
      legendButton.className = "radar-legend-button";
      legendButton.style.setProperty("--legend-color", method.color);
      legendButton.setAttribute("aria-pressed", "true");
      legendButton.setAttribute("aria-label", `Toggle ${method.name}`);
      legendButton.innerHTML = `<span class="method-swatch" aria-hidden="true"></span><span>${method.name}</span>`;

      const highlightLegend = () => {
        if (visibleMethods.has(method.name)) highlightMethod(method.name);
      };
      legendButton.addEventListener("pointerenter", highlightLegend);
      legendButton.addEventListener("pointerleave", () => highlightMethod());
      legendButton.addEventListener("focus", highlightLegend);
      legendButton.addEventListener("blur", () => highlightMethod());
      legendButton.addEventListener("click", () => {
        if (visibleMethods.has(method.name)) {
          visibleMethods.delete(method.name);
        } else {
          visibleMethods.add(method.name);
        }
        const isVisible = visibleMethods.has(method.name);
        group.classList.toggle("is-hidden", !isVisible);
        legendButton.classList.toggle("is-off", !isVisible);
        legendButton.setAttribute("aria-pressed", String(isVisible));
        hideTooltip();
        highlightMethod();
      });

      radarLegend.appendChild(legendButton);
      legendButtons.set(method.name, legendButton);
    });

    radarSvg.addEventListener("pointerleave", () => {
      hideTooltip();
      highlightMethod();
    });
    window.addEventListener("resize", hideTooltip, { passive: true });
    radarWrap.addEventListener("scroll", hideTooltip, { passive: true });
  }

  const spatialGrid = document.getElementById("spatial-grid");
  if (spatialGrid) {
    const spatialMethods = [
      { name: "SdLIP-256px-Qwen3-8B", shortName: "SdLIP", color: "#3B7D23" },
      { name: "SenseNova-SI-Qwen3-VL-8B", shortName: "SenseNova-SI", color: "#5D2DD6" },
      { name: "Cambrian-S-7B", shortName: "Cambrian-S", color: "#C04F15" },
    ];
    const benchmarks = [
      { name: "VSI-Bench", values: [71.4, 64.8, 62.9] },
      { name: "3DSRBench", values: [54.9, 53.2, 45.0] },
      { name: "EmbSpatial", values: [71.6, 72.5, 72.8] },
      { name: "MMSI", values: [38.2, 38.1, 27.1] },
      { name: "MindCube", values: [92.9, 73.8, 37.9] },
      { name: "ViewSpatial", values: [59.6, 51.2, 41.3] },
      { name: "BLINK", values: [54.1, 61.9, 37.9] },
      { name: "SITE", values: [33.0, 49.6, 36.1] },
    ];
    const barCenters = [36, 90, 144];

    benchmarks.forEach((benchmark, benchmarkIndex) => {
      const card = document.createElement("div");
      card.className = "spatial-chart";
      const svg = makeSvg("svg", {
        viewBox: "0 0 180 120",
        role: "img",
        "aria-label": `${benchmark.name}: SdLIP-256px-Qwen3-8B, SenseNova-SI-Qwen3-VL-8B, and Cambrian-S-7B comparison`,
      });
      svg.appendChild(makeSvg("text", { x: 9, y: 16, class: "spatial-chart-title" }, benchmark.name));
      svg.appendChild(makeSvg("line", { x1: 9, y1: 108, x2: 171, y2: 108, class: "spatial-baseline" }));
      const minimum = Math.min(...benchmark.values);
      const maximum = Math.max(...benchmark.values);
      const range = maximum - minimum || 1;
      const baseline = Math.max(0, minimum - range * 1.5);

      spatialMethods.forEach((method, methodIndex) => {
        const value = benchmark.values[methodIndex];
        const height = 16 + ((value - baseline) / (maximum - baseline)) * 52;
        const y = 108 - height;
        const centerX = barCenters[methodIndex];
        const bar = makeSvg("rect", {
          x: centerX - 10,
          y,
          width: 20,
          height,
          rx: 4,
          class: "spatial-bar",
          fill: method.color,
          tabindex: 0,
          focusable: "true",
          role: "img",
          "aria-label": `${method.name}, ${benchmark.name}: ${value.toFixed(1)}`,
        });
        bar.style.animationDelay = `${benchmarkIndex * 55 + methodIndex * 75}ms`;
        bar.appendChild(makeSvg("title", {}, `${method.name}, ${benchmark.name}: ${value.toFixed(1)}`));
        svg.appendChild(bar);
        svg.appendChild(makeSvg("text", {
          x: centerX,
          y: y - 9,
          class: "spatial-value",
          "text-anchor": "middle",
        }, value.toFixed(1)));
      });

      card.appendChild(svg);
      spatialGrid.appendChild(card);
    });

    const legend = document.createElement("div");
    legend.className = "spatial-legend";
    legend.setAttribute("aria-label", "Compared methods");
    spatialMethods.forEach((method) => {
      const item = document.createElement("div");
      item.className = "spatial-legend-item";
      const swatch = document.createElement("span");
      swatch.className = "spatial-legend-swatch";
      swatch.style.backgroundColor = method.color;
      swatch.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.textContent = method.name;
      item.append(swatch, label);
      legend.appendChild(item);
    });
    spatialGrid.appendChild(legend);
  }

  const benchmarkMethods = [
    { name: "SigLIP2", color: "#C04F15" },
    { name: "DINOv3", color: "#D86ECC" },
    { name: "WebSSL", color: "#46B1E1" },
    { name: "SdLIP", color: "#3B7D23" },
  ];
  const benchmarkData = {
    spatial: [
      { name: "VSI-Bench", values: [51.2, 54.9, 53.7, 61.1] },
      { name: "3DSRBench", values: [47.0, 49.0, 48.4, 52.4] },
      { name: "EmbSpatial", values: [67.2, 65.9, 67.4, 73.6] },
      { name: "MMSI", values: [35.0, 34.8, 35.7, 38.6] },
      { name: "MindCube", values: [52.0, 65.4, 52.4, 67.3] },
      { name: "ViewSpatial", values: [46.6, 52.5, 48.1, 54.0] },
      { name: "BLINK", values: [43.5, 44.2, 43.7, 53.0] },
      { name: "SITE", values: [23.0, 22.2, 24.7, 28.9] },
    ],
    vqaGeneral: [
      { name: "MME-P", values: [1519.3, 1550.5, 1445.8, 1540.8] },
      { name: "SEED", values: [72.3, 72.5, 69.6, 73.5] },
      { name: "MMB-EN", values: [81.6, 73.2, 73.2, 78.6] },
      { name: "GQA", values: [63.5, 64.2, 61.4, 64.6] },
      { name: "POPE", values: [85.9, 87.2, 85.3, 87.6] },
      { name: "MMStar", values: [45.0, 40.9, 37.3, 49.3] },
    ],
    vqaKnowledge: [
      { name: "MMMU", values: [45.6, 43.7, 46.7, 42.4] },
      { name: "MathVista", values: [38.9, 22.7, 25.4, 39.6] },
      { name: "AI2D", values: [73.9, 73.5, 68.1, 75.2] },
      { name: "SQA", values: [78.6, 73.6, 73.1, 79.7] },
    ],
    vqaOCR: [
      { name: "ChartQA", values: [35.3, 20.9, 14.0, 33.7] },
      { name: "TextVQA", values: [62.1, 53.5, 49.1, 57.9] },
      { name: "OCRBench", values: [43.1, 24.1, 5.6, 34.2] },
      { name: "DocVQA", values: [29.9, 16.6, 12.6, 20.7] },
    ],
    vqaCentric: [
      { name: "MMVP", values: [36.7, 41.3, 37.3, 46.7] },
      { name: "RealWorldQA", values: [55.4, 58.0, 55.8, 57.7] },
      { name: "CV-Bench 2D", values: [73.0, 68.2, 51.9, 70.4] },
      { name: "CV-Bench 3D", values: [70.3, 67.8, 53.4, 73.5] },
    ],
    libero: [
      { name: "LIBERO Spatial", values: [90.2, 91.2, 91.8, 93.8] },
      { name: "LIBERO Object", values: [98.6, 97.6, 97.0, 99.0] },
      { name: "LIBERO Goal", values: [89.8, 90.6, 94.0, 94.6] },
      { name: "LIBERO Long", values: [73.6, 82.8, 78.6, 85.6] },
      { name: "LIBERO Avg", values: [88.1, 90.6, 90.4, 93.3] },
    ],
    calvin: [
      { name: "CALVIN Task 1", values: [93.2, 95.1, 83.6, 93.6] },
      { name: "CALVIN Task 2", values: [82.0, 84.7, 71.4, 85.0] },
      { name: "CALVIN Task 3", values: [71.6, 74.2, 61.2, 76.3] },
      { name: "CALVIN Task 4", values: [63.1, 63.7, 52.5, 69.1] },
      { name: "CALVIN Task 5", values: [52.1, 53.2, 42.0, 61.5] },
      { name: "CALVIN Avg Len", values: [3.62, 3.71, 3.11, 3.86], decimals: 2 },
    ],
    depth: [
      { name: "KITTI AbsRel ↓", values: [0.213, 0.139, 0.144, 0.127], decimals: 3 },
      { name: "KITTI δ1 ↑", values: [63.3, 81.7, 81.0, 84.7] },
      { name: "NYUv2 AbsRel ↓", values: [0.179, 0.115, 0.110, 0.114], decimals: 3 },
      { name: "NYUv2 δ1 ↑", values: [72.5, 87.9, 89.2, 88.1] },
    ],
    segmentation: [
      { name: "ADE20K", values: [39.4, 50.6, 42.2, 51.0] },
      { name: "PASCAL VOC", values: [72.7, 83.3, 77.2, 84.5] },
    ],
  };
  benchmarkData.vqa = [
    ...benchmarkData.vqaGeneral,
    ...benchmarkData.vqaKnowledge,
    ...benchmarkData.vqaOCR,
    ...benchmarkData.vqaCentric,
  ];
  const resultRadarData = {
    spatial: benchmarkData.spatial,
    vqa: benchmarkData.vqa,
    robotic: [...benchmarkData.libero, ...benchmarkData.calvin].filter((benchmark) => !benchmark.name.includes("Avg")),
    dense: [...benchmarkData.depth, ...benchmarkData.segmentation],
  };

  document.querySelectorAll("[data-result-radar]").forEach((container) => {
    const benchmarks = resultRadarData[container.dataset.resultRadar] || [];
    const axisCount = benchmarks.length;
    const center = { x: 320, y: 280 };
    const radius = 190;
    const labelRadius = 238;
    const svg = makeSvg("svg", {
      viewBox: "0 0 640 560",
      class: "result-radar-svg",
      role: "img",
      "aria-label": `${container.dataset.resultRadar} comparison of SigLIP2, DINOv3, WebSSL, and SdLIP`,
    });
    const seriesGroups = new Map();
    const baselineScale = container.dataset.resultRadar === "dense" ? 0.75 : 1.5;

    const pointAtRatio = (index, ratio) => {
      const angle = (-90 + index * (360 / axisCount)) * (Math.PI / 180);
      return {
        x: center.x + Math.cos(angle) * radius * ratio,
        y: center.y + Math.sin(angle) * radius * ratio,
        angle,
      };
    };
    const pointAt = (index, value, benchmark) => {
      const minimum = Math.min(...benchmark.values);
      const maximum = Math.max(...benchmark.values);
      const range = maximum - minimum || 1;
      if (benchmark.name.includes("AbsRel")) {
        const baseline = maximum + range * baselineScale;
        return pointAtRatio(index, (baseline - value) / (baseline - minimum));
      }
      const baseline = Math.max(0, minimum - range * baselineScale);
      return pointAtRatio(index, (value - baseline) / (maximum - baseline));
    };
    const gridPoints = (ratio) => benchmarks.map((_, index) => {
      const point = pointAtRatio(index, ratio);
      return `${point.x.toFixed(2)},${point.y.toFixed(2)}`;
    }).join(" ");

    const gridLayer = makeSvg("g", { "aria-hidden": "true" });
    [0.25, 0.5, 0.75, 1].forEach((ring) => {
      gridLayer.appendChild(makeSvg("polygon", {
        points: gridPoints(ring),
        class: ring === 1 ? "radar-grid radar-grid-outer" : "radar-grid",
      }));
    });
    benchmarks.forEach((benchmark, index) => {
      const outer = pointAtRatio(index, 1);
      gridLayer.appendChild(makeSvg("line", {
        x1: center.x,
        y1: center.y,
        x2: outer.x,
        y2: outer.y,
        class: "radar-axis",
      }));
      const label = pointAtRatio(index, labelRadius / radius);
      const horizontal = Math.cos(label.angle);
      let anchor = horizontal > 0.3 ? "start" : horizontal < -0.3 ? "end" : "middle";
      if (container.dataset.resultRadar === "spatial" && benchmark.name === "3DSRBench") {
        label.x -= 20;
        label.y += 20;
        anchor = "start";
      }
      if (container.dataset.resultRadar === "robotic" && benchmark.name === "LIBERO Object") {
        label.y += 52;
      }
      gridLayer.appendChild(makeSvg("text", {
        x: label.x,
        y: label.y,
        class: axisCount > 10 ? "result-axis-label result-axis-small" : "result-axis-label",
        "text-anchor": anchor,
        "dominant-baseline": "middle",
      }, benchmark.name));
    });
    svg.appendChild(gridLayer);

    const highlightMethod = (name = null) => {
      seriesGroups.forEach((group, methodName) => {
        group.classList.toggle("is-dimmed", Boolean(name && name !== methodName));
      });
    };

    benchmarkMethods.forEach((method, methodIndex) => {
      const group = makeSvg("g", {
        class: "radar-series result-series",
        "data-method": method.name,
      });
      group.style.animationDelay = `${methodIndex * 90}ms`;
      const polygon = makeSvg("polygon", {
        points: benchmarks.map((benchmark, index) => {
          const point = pointAt(index, benchmark.values[methodIndex], benchmark);
          return `${point.x.toFixed(2)},${point.y.toFixed(2)}`;
        }).join(" "),
        class: "radar-area",
        fill: "none",
        stroke: method.color,
      });
      polygon.addEventListener("pointerenter", () => highlightMethod(method.name));
      polygon.addEventListener("pointerleave", () => highlightMethod());
      group.appendChild(polygon);

      benchmarks.forEach((benchmark, axisIndex) => {
        const value = benchmark.values[methodIndex];
        const coordinates = pointAt(axisIndex, value, benchmark);
        const decimals = benchmark.decimals ?? 1;
        const point = makeSvg("circle", {
          cx: coordinates.x,
          cy: coordinates.y,
          r: 4,
          class: "radar-point",
          fill: method.color,
          tabindex: 0,
          focusable: "true",
          role: "img",
          "aria-label": `${method.name}, ${benchmark.name}: ${value.toFixed(decimals)}`,
        });
        point.appendChild(makeSvg("title", {}, `${method.name}, ${benchmark.name}: ${value.toFixed(decimals)}`));
        point.addEventListener("pointerenter", () => highlightMethod(method.name));
        point.addEventListener("pointerleave", () => highlightMethod());
        point.addEventListener("focus", () => highlightMethod(method.name));
        point.addEventListener("blur", () => highlightMethod());
        group.appendChild(point);

        if (axisCount <= 9) {
          const tangentOffset = (methodIndex - 1.5) * 10;
          const labelX = coordinates.x + Math.cos(coordinates.angle) * 14 - Math.sin(coordinates.angle) * tangentOffset;
          const labelY = coordinates.y + Math.sin(coordinates.angle) * 14 + Math.cos(coordinates.angle) * tangentOffset;
          group.appendChild(makeSvg("text", {
            x: labelX,
            y: labelY,
            class: "radar-value-label",
            fill: method.color,
            "text-anchor": "middle",
            "dominant-baseline": "middle",
          }, value.toFixed(decimals)));
        }
      });
      svg.appendChild(group);
      seriesGroups.set(method.name, group);
    });
    svg.addEventListener("pointerleave", () => highlightMethod());
    container.appendChild(svg);

    const legend = document.createElement("div");
    legend.className = "result-radar-legend";
    legend.setAttribute("aria-label", "Compared vision encoders");
    benchmarkMethods.forEach((method) => {
      const item = document.createElement("span");
      item.className = "spatial-legend-item";
      const swatch = document.createElement("i");
      swatch.className = "spatial-legend-swatch";
      swatch.style.backgroundColor = method.color;
      swatch.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.textContent = method.name;
      item.append(swatch, label);
      legend.appendChild(item);
    });
    container.appendChild(legend);
  });

  const benchmarkBarCenters = [30, 77, 123, 170];

  document.querySelectorAll("[data-benchmark-grid]").forEach((grid) => {
    const benchmarks = benchmarkData[grid.dataset.benchmarkGrid] || [];
    benchmarks.forEach((benchmark, benchmarkIndex) => {
      const card = document.createElement("div");
      card.className = "spatial-chart benchmark-card";
      const svg = makeSvg("svg", {
        viewBox: "0 0 200 125",
        role: "img",
        "aria-label": `${benchmark.name}: comparison of SigLIP2, DINOv3, WebSSL, and SdLIP`,
      });
      svg.appendChild(makeSvg("text", { x: 9, y: 16, class: "spatial-chart-title" }, benchmark.name));
      svg.appendChild(makeSvg("line", { x1: 9, y1: 108, x2: 191, y2: 108, class: "spatial-baseline" }));
      const minimum = Math.min(...benchmark.values);
      const maximum = Math.max(...benchmark.values);
      const range = maximum - minimum || 1;
      const baseline = Math.max(0, minimum - range * 1.5);

      benchmarkMethods.forEach((method, methodIndex) => {
        const value = benchmark.values[methodIndex];
        const height = 16 + ((value - baseline) / (maximum - baseline)) * 52;
        const y = 108 - height;
        const centerX = benchmarkBarCenters[methodIndex];
        const decimals = benchmark.decimals ?? 1;
        const bar = makeSvg("rect", {
          x: centerX - 9,
          y,
          width: 18,
          height,
          rx: 4,
          class: "spatial-bar",
          fill: method.color,
          tabindex: 0,
          focusable: "true",
          role: "img",
          "aria-label": `${method.name}, ${benchmark.name}: ${value.toFixed(decimals)}`,
        });
        bar.style.animationDelay = `${benchmarkIndex * 45 + methodIndex * 65}ms`;
        bar.appendChild(makeSvg("title", {}, `${method.name}, ${benchmark.name}: ${value.toFixed(decimals)}`));
        svg.appendChild(bar);
        svg.appendChild(makeSvg("text", {
          x: centerX,
          y: y - 9,
          class: "spatial-value",
          "text-anchor": "middle",
        }, value.toFixed(decimals)));
      });
      card.appendChild(svg);
      grid.appendChild(card);
    });
  });

  const initializePcaComparison = (comparison) => {
    if (comparison.dataset.initialized === "true") return;
    const range = comparison.querySelector(".pca-range");
    if (!range) return;
    const updateDivider = () => {
      const value = Number(range.value);
      comparison.style.setProperty("--split", `${value}%`);
      range.setAttribute("aria-valuetext", `${value}% DINOv3, ${100 - value}% SdLIP`);
    };
    range.addEventListener("input", updateDivider);
    comparison.dataset.initialized = "true";
    updateDivider();
  };

  document.querySelectorAll(".pca-compare").forEach(initializePcaComparison);

  const pcaDialog = document.getElementById("pca-dialog");
  const dialogSlider = document.getElementById("pca-dialog-slider");
  const dialogTitle = document.getElementById("pca-dialog-title");
  const dialogOriginal = document.getElementById("pca-dialog-original");
  const dialogClose = document.getElementById("pca-dialog-close");
  let dialogTrigger = null;

  if (pcaDialog && dialogSlider && dialogTitle && dialogOriginal && dialogClose) {
    const closeDialog = () => {
      if (pcaDialog.open) pcaDialog.close();
    };

    dialogClose.addEventListener("click", closeDialog);
    pcaDialog.addEventListener("click", (event) => {
      if (event.target === pcaDialog) closeDialog();
    });
    pcaDialog.addEventListener("close", () => {
      document.body.classList.remove("modal-open");
      dialogSlider.replaceChildren();
      if (dialogTrigger) dialogTrigger.focus();
    });

    document.querySelectorAll(".pca-scene > img").forEach((image) => {
      const card = image.closest(".pca-card");
      const title = card.querySelector("h4").textContent;
      const thumbnail = document.createElement("span");
      thumbnail.className = "pca-thumb";
      image.parentNode.insertBefore(thumbnail, image);
      thumbnail.appendChild(image);
      const badge = document.createElement("span");
      badge.className = "pca-zoom-badge";
      badge.setAttribute("aria-hidden", "true");
      badge.innerHTML = '<svg viewBox="0 0 20 20"><circle cx="8.5" cy="8.5" r="4.8" fill="none" stroke="currentColor" stroke-width="1.8"></circle><path d="m12 12 4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path></svg>';
      thumbnail.appendChild(badge);
      image.tabIndex = 0;
      image.title = "Click to enlarge";
      image.setAttribute("role", "button");
      image.setAttribute("aria-label", `Open ${title} original image and comparison`);

      const openDialog = () => {
        dialogTrigger = image;
        dialogTitle.textContent = title;
        dialogOriginal.src = image.src;
        dialogOriginal.alt = `Original image: ${title}`;
        const comparison = card.querySelector(".pca-compare").cloneNode(true);
        comparison.dataset.initialized = "false";
        initializePcaComparison(comparison);
        dialogSlider.replaceChildren(comparison);
        document.body.classList.add("modal-open");
        pcaDialog.showModal();
        dialogClose.focus();
      };

      image.addEventListener("click", openDialog);
      image.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openDialog();
        }
      });
    });
  }

  const copyButton = document.getElementById("copy-bibtex");
  const bibtexCode = document.getElementById("bibtex-code");

  const fallbackCopy = (text) => {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }
    textarea.remove();
    return copied;
  };

  if (copyButton && bibtexCode) {
    copyButton.addEventListener("click", async () => {
      const text = bibtexCode.textContent;
      let copied = false;
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(text);
          copied = true;
        } catch (error) {
          copied = fallbackCopy(text);
        }
      } else {
        copied = fallbackCopy(text);
      }

      copyButton.textContent = copied ? "Copied" : "Copy failed";
      copyButton.classList.toggle("is-copied", copied);
      window.setTimeout(() => {
        copyButton.textContent = "Copy BibTeX";
        copyButton.classList.remove("is-copied");
      }, 1800);
    });
  }
})();
