import { MAX_TAG_LENGTH, PLANT_KINDS, PLANT_NAMES, type PlantKind, type Tag } from "./ideaStore";
import { plantSvg } from "./plants";

export interface TagPickerOptions {
  /** The tags to offer, read each time the picker redraws so new tags appear. */
  tags: () => Tag[];
  initialTag: string | null;
  /** Saves a new tag and returns it, or throws an Error whose message explains the problem. */
  createTag: (name: string, plant: PlantKind) => Tag;
  /** Called when the new tag fields open or close, so the page can clear away everything else meanwhile. */
  onNewTagPanelToggle: (isOpen: boolean) => void;
}

export interface TagPicker {
  element: HTMLElement;
  selectedTag: () => string | null;
}

/**
 * Optional tag choice: tap a tag to select it, tap it again to clear it,
 * or make a new tag and choose the plant it grows as.
 */
export function createTagPicker(options: TagPickerOptions): TagPicker {
  let selectedTag = options.initialTag;
  let newTagPlant: PlantKind = "coneflower";

  const element = document.createElement("div");
  element.className = "tag-picker";
  element.innerHTML = `
    <div class="tag-row" role="group" aria-label="Tags"></div>
    <div class="new-tag" hidden>
      <label class="field-label" for="new-tag-name">New tag name</label>
      <input id="new-tag-name" type="text" placeholder="e.g. Song lyrics, Startup ideas" maxlength="${MAX_TAG_LENGTH}" autocomplete="off" aria-describedby="new-tag-error" />
      <p class="status error" id="new-tag-error" role="status" aria-live="polite"></p>
      <p class="field-label" id="plant-label">Grows as a</p>
      <div class="plant-picker" role="radiogroup" aria-labelledby="plant-label"></div>
      <div class="button-row">
        <button type="button" class="secondary" data-action="add-tag">Add tag</button>
        <button type="button" class="link" data-action="cancel-tag">Cancel</button>
      </div>
    </div>
  `;
  const tagRow = element.querySelector<HTMLElement>(".tag-row")!;
  const newTagPanel = element.querySelector<HTMLElement>(".new-tag")!;
  const newTagName = element.querySelector<HTMLInputElement>("#new-tag-name")!;
  const plantPicker = element.querySelector<HTMLElement>(".plant-picker")!;
  const newTagError = element.querySelector<HTMLElement>("#new-tag-error")!;

  function renderTags(): void {
    const tagChips = options.tags().map((tag) => {
      const chip = chipWithPlant(tag.name, tag.plant);
      chip.setAttribute("aria-pressed", String(tag.name === selectedTag));
      chip.addEventListener("click", () => {
        selectedTag = selectedTag === tag.name ? null : tag.name;
        renderTags();
      });
      return chip;
    });
    const newTagChip = document.createElement("button");
    newTagChip.type = "button";
    newTagChip.className = "chip add-chip";
    newTagChip.textContent = "+ New tag";
    newTagChip.addEventListener("click", () => {
      newTagPanel.hidden = false;
      tagRow.hidden = true;
      options.onNewTagPanelToggle(true);
      newTagName.focus();
    });
    tagRow.replaceChildren(...tagChips, newTagChip);
  }

  function renderPlantPicker(): void {
    plantPicker.replaceChildren(
      ...PLANT_KINDS.map((kind) => {
        const chip = chipWithPlant(PLANT_NAMES[kind], kind);
        chip.setAttribute("role", "radio");
        chip.setAttribute("aria-checked", String(kind === newTagPlant));
        chip.addEventListener("click", () => {
          newTagPlant = kind;
          renderPlantPicker();
        });
        return chip;
      }),
    );
  }

  function closeNewTagPanel(): void {
    newTagName.value = "";
    newTagError.textContent = "";
    newTagPanel.hidden = true;
    tagRow.hidden = false;
    options.onNewTagPanelToggle(false);
  }

  function addTag(): void {
    try {
      selectedTag = options.createTag(newTagName.value, newTagPlant).name;
    } catch (error) {
      newTagError.textContent = error instanceof Error ? error.message : "Couldn't add that tag. Try again.";
      newTagName.focus();
      return;
    }
    closeNewTagPanel();
    renderTags();
  }

  newTagPanel.addEventListener("click", (event) => {
    const action = (event.target as HTMLElement).dataset.action;
    if (action === "add-tag") {
      addTag();
    } else if (action === "cancel-tag") {
      closeNewTagPanel();
    }
  });
  // Clear the message once they start fixing the name.
  newTagName.addEventListener("input", () => {
    newTagError.textContent = "";
  });
  newTagName.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addTag();
    }
  });

  renderTags();
  renderPlantPicker();
  return { element, selectedTag: () => selectedTag };
}

function chipWithPlant(label: string, plant: PlantKind): HTMLButtonElement {
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "chip";
  chip.innerHTML = plantSvg(plant, 3, "");
  chip.querySelector("svg")?.setAttribute("aria-hidden", "true");
  chip.append(label);
  return chip;
}
