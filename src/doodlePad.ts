/**
 * Where the doodle is saved, as a photo on its cream paper, so it's still there the next time the page
 * opens and can become a new idea's photo even if the phone reloads the page on the way.
 */
export const DOODLE_KEY = "idea-journal:doodle";

/** Pen and eraser widths, in screen pixels, from thinnest to thickest. */
export const STROKE_SIZES = [
  { label: "Thin", width: 3 },
  { label: "Medium", width: 8 },
  { label: "Thick", width: 18 },
] as const;

const DEFAULT_SIZE_INDEX = 1;
/** Ink colors, all dark enough to show on the cream paper; black is picked when the page opens. */
export const INK_COLORS = [
  { label: "Black", color: "#2b2a26" },
  { label: "Red", color: "#d62828" },
  { label: "Orange", color: "#ef7d00" },
  { label: "Yellow", color: "#e6b000" },
  { label: "Green", color: "#2f9e44" },
  { label: "Blue", color: "#1c6dd0" },
  { label: "Purple", color: "#7b3fbf" },
  { label: "Brown", color: "#8b5a2b" },
] as const;
/** Matches the paper's color in the stylesheet, so a planted doodle looks the same in its photo. */
const PAPER_COLOR = "#fffdf7";
/** High enough that saving the doodle again after each visit doesn't blur it. */
const PHOTO_QUALITY = 0.92;
/** The eraser is wider than the pen at each size, so scribbles come off in a few swipes. */
const ERASER_SCALE = 2.5;
/** How long Undo stays on offer after clearing the page, matching Undo after completing an idea. */
const CLEAR_UNDO_MS = 6000;

type Tool = "pen" | "eraser";

/**
 * A sheet of paper to scribble on with a finger or mouse, with a pen in eight colors, an eraser,
 * and three stroke sizes. The drawing is saved after every stroke. Clear page wipes it all, after asking
 * first, and offers an Undo for a few seconds afterward. Plant this doodle calls onPlant, which can
 * read the saved doodle from DOODLE_KEY to start a new idea with it.
 */
export function createDoodlePad(
  storage: Storage,
  onPlant: () => void,
  win: Window = window,
  /** Called whenever the saved doodle changes, so it can be saved to the account too. */
  onChange: () => void = () => {},
): HTMLElement {
  const pad = document.createElement("section");
  pad.className = "doodle-pad";
  pad.innerHTML = `
    <div class="doodle-tools">
      <div class="doodle-tool-group" role="group" aria-label="Tool">
        <button type="button" class="doodle-tool" data-tool="pen" aria-pressed="true">Pen</button>
        <button type="button" class="doodle-tool" data-tool="eraser" aria-pressed="false">Eraser</button>
      </div>
      <div class="doodle-tool-group" role="group" aria-label="Stroke size">
        ${STROKE_SIZES.map(
          (size, index) => `
          <button type="button" class="doodle-size" data-size="${index}" aria-label="${size.label}" aria-pressed="${
            index === DEFAULT_SIZE_INDEX
          }"><span class="doodle-dot" style="--dot: ${Math.min(size.width, 14)}px"></span></button>`,
        ).join("")}
      </div>
      <button type="button" class="link danger-link doodle-clear" data-action="ask-clear">Clear page</button>
    </div>
    <div class="doodle-colors" role="group" aria-label="Pen color">
      ${INK_COLORS.map(
        (ink, index) => `
        <button type="button" class="doodle-color" data-color="${index}" aria-label="${ink.label}" aria-pressed="${
          index === 0
        }" style="--ink: ${ink.color}"></button>`,
      ).join("")}
    </div>
    <div class="confirm-delete doodle-confirm" hidden>
      <p class="confirm-text">Clear the whole page?</p>
      <div class="button-row">
        <button type="button" class="danger" data-action="clear">Clear</button>
        <button type="button" class="link" data-action="keep">Keep drawing</button>
      </div>
    </div>
    <p class="status doodle-status" role="status" aria-live="polite"></p>
    <canvas class="doodle-canvas" aria-label="Doodle space. Draw with your finger or mouse."></canvas>
    <p class="hint doodle-hint">Scribble anything. Your doodle stays here until you erase it or clear the page.</p>
    <button type="button" class="primary doodle-plant" data-action="plant">Plant this doodle</button>
  `;

  const canvas = pad.querySelector<HTMLCanvasElement>("canvas")!;
  const clearButton = pad.querySelector<HTMLButtonElement>(".doodle-clear")!;
  const confirmClear = pad.querySelector<HTMLElement>(".doodle-confirm")!;
  const status = pad.querySelector<HTMLElement>(".doodle-status")!;
  let statusTimer: ReturnType<typeof setTimeout> | undefined;
  let tool: Tool = "pen";
  let sizeIndex = DEFAULT_SIZE_INDEX;
  let inkColor: string = INK_COLORS[0].color;
  let context: CanvasRenderingContext2D | null = null;
  let lastPoint: { x: number; y: number } | undefined;

  function setPressed(selector: string, chosen: Element): void {
    pad.querySelectorAll(selector).forEach((button) => button.setAttribute("aria-pressed", String(button === chosen)));
  }

  pad.addEventListener("click", (event) => {
    const target = event.target as Element;
    const toolButton = target.closest<HTMLButtonElement>(".doodle-tool");
    const sizeButton = target.closest<HTMLButtonElement>(".doodle-size");
    const colorButton = target.closest<HTMLButtonElement>(".doodle-color");
    if (colorButton !== null) {
      inkColor = INK_COLORS[Number(colorButton.dataset.color)].color;
      setPressed(".doodle-color", colorButton);
      pad.style.setProperty("--ink", inkColor);
      // Picking a color means drawing with it, so switch back from the eraser.
      tool = "pen";
      setPressed(".doodle-tool", pad.querySelector('.doodle-tool[data-tool="pen"]')!);
    } else if (toolButton !== null) {
      tool = toolButton.dataset.tool === "eraser" ? "eraser" : "pen";
      setPressed(".doodle-tool", toolButton);
    } else if (sizeButton !== null) {
      sizeIndex = Number(sizeButton.dataset.size);
      setPressed(".doodle-size", sizeButton);
    }
    switch (target.closest<HTMLButtonElement>("button")?.dataset.action) {
      case "ask-clear":
        clearButton.hidden = true;
        confirmClear.hidden = false;
        break;
      case "keep":
        confirmClear.hidden = true;
        clearButton.hidden = false;
        break;
      case "clear":
        clearPage();
        break;
      case "plant":
        plantDoodle();
        break;
    }
  });

  function clearPage(): void {
    const cleared = storage.getItem(DOODLE_KEY);
    context?.clearRect(0, 0, canvas.width, canvas.height);
    try {
      storage.removeItem(DOODLE_KEY);
    } catch {
      // Nothing to remove if storage is blocked; the page is still wiped.
    }
    onChange();
    confirmClear.hidden = true;
    clearButton.hidden = false;
    const undo = document.createElement("button");
    undo.type = "button";
    undo.className = "undo-button";
    undo.textContent = "Undo";
    undo.addEventListener("click", () => {
      if (cleared !== null) {
        try {
          storage.setItem(DOODLE_KEY, cleared);
        } catch {
          // The doodle still comes back on screen; it just won't be there next time.
        }
        drawSaved(cleared);
        onChange();
      }
      showStatus("Doodle brought back.");
    });
    showStatus("Page cleared.", undo, CLEAR_UNDO_MS);
  }

  function plantDoodle(): void {
    const saved = storage.getItem(DOODLE_KEY);
    if (saved === null) {
      showStatus("Draw something first, then plant it as an idea.");
      return;
    }
    onPlant();
  }

  function showStatus(message: string, action?: HTMLElement, durationMs = 3000): void {
    clearTimeout(statusTimer);
    status.replaceChildren(message);
    if (action !== undefined) {
      status.append(" ", action);
    }
    statusTimer = setTimeout(() => status.replaceChildren(), durationMs);
  }

  /** Paints a saved doodle onto the paper, stretched to fill it. */
  function drawSaved(dataUrl: string): void {
    const box = canvas.getBoundingClientRect();
    const image = new Image();
    image.onload = () => {
      if (context === null) {
        return;
      }
      context.globalCompositeOperation = "source-over";
      context.clearRect(0, 0, box.width, box.height);
      context.drawImage(image, 0, 0, box.width, box.height);
    };
    image.src = dataUrl;
  }

  /** Sizes the canvas to its place on the screen, sharp on high-resolution phones, and redraws the saved doodle. */
  function setUpCanvas(): void {
    const box = canvas.getBoundingClientRect();
    const scale = win.devicePixelRatio || 1;
    const width = Math.round(box.width * scale);
    const height = Math.round(box.height * scale);
    // Scrolling on an iPhone shows and hides Safari's toolbar, which counts as a resize. Leaving the
    // paper alone when its size hasn't really changed keeps the doodle from flickering.
    if (context !== null && canvas.width === width && canvas.height === height) {
      return;
    }
    // Resizing a canvas wipes it, so keep a copy of what's drawn to paint straight back.
    const drawing = context === null ? undefined : copyOf(canvas);
    canvas.width = width;
    canvas.height = height;
    context = canvas.getContext("2d");
    if (context === null) {
      return;
    }
    context.scale(scale, scale);
    context.lineCap = "round";
    context.lineJoin = "round";
    if (drawing !== undefined) {
      context.drawImage(drawing, 0, 0, box.width, box.height);
      return;
    }
    const saved = storage.getItem(DOODLE_KEY);
    if (saved !== null) {
      drawSaved(saved);
    }
  }

  function pointAt(event: PointerEvent): { x: number; y: number } {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function drawTo(point: { x: number; y: number }): void {
    if (context === null || lastPoint === undefined) {
      return;
    }
    const width = STROKE_SIZES[sizeIndex].width;
    context.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
    context.strokeStyle = inkColor;
    context.lineWidth = tool === "eraser" ? width * ERASER_SCALE : width;
    context.beginPath();
    context.moveTo(lastPoint.x, lastPoint.y);
    // A tap without moving still leaves a dot.
    context.lineTo(point.x + (point.x === lastPoint.x && point.y === lastPoint.y ? 0.01 : 0), point.y);
    context.stroke();
    lastPoint = point;
  }

  function save(): void {
    try {
      storage.setItem(DOODLE_KEY, asPhoto(canvas));
    } catch {
      // If storage is full, the doodle still shows; it just won't be there next time.
    }
    onChange();
  }

  canvas.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
    lastPoint = pointAt(event);
    drawTo(lastPoint);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (lastPoint !== undefined) {
      drawTo(pointAt(event));
    }
  });
  const endStroke = () => {
    if (lastPoint !== undefined) {
      lastPoint = undefined;
      save();
    }
  };
  canvas.addEventListener("pointerup", endStroke);
  canvas.addEventListener("pointercancel", endStroke);

  // The canvas only has a size once the page has put it on the screen, and turning the phone changes that size.
  queueMicrotask(() => {
    if (canvas.isConnected) {
      setUpCanvas();
    }
  });
  const fitToScreen = () => {
    if (canvas.isConnected) {
      setUpCanvas();
    } else {
      win.removeEventListener("resize", fitToScreen);
    }
  };
  win.addEventListener("resize", fitToScreen);

  return pad;
}

function copyOf(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement("canvas");
  copy.width = canvas.width;
  copy.height = canvas.height;
  copy.getContext("2d")?.drawImage(canvas, 0, 0);
  return copy;
}

/** The doodle on its cream paper as a JPEG, the same kind of picture as the photos ideas already hold. */
function asPhoto(canvas: HTMLCanvasElement): string {
  const photo = document.createElement("canvas");
  photo.width = canvas.width;
  photo.height = canvas.height;
  const context = photo.getContext("2d");
  if (context === null) {
    return canvas.toDataURL("image/png");
  }
  context.fillStyle = PAPER_COLOR;
  context.fillRect(0, 0, photo.width, photo.height);
  context.drawImage(canvas, 0, 0);
  return photo.toDataURL("image/jpeg", PHOTO_QUALITY);
}
