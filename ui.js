(function () {
const { filterAndSortPrompts } = window.PromptlySearch;

const categoryColors = ["#db6ca0", "#8d9acc", "#d39972", "#8eb493", "#bb91c8", "#d3b06b"];
const georgianMonths = ["იანვარი", "თებერვალი", "მარტი", "აპრილი", "მაისი", "ივნისი", "ივლისი", "აგვისტო", "სექტემბერი", "ოქტომბერი", "ნოემბერი", "დეკემბერი"];

function node(tag, className = "", text = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== "") element.textContent = text;
  return element;
}

function button(text, className, action, label = text) {
  const element = node("button", className, text);
  element.type = "button";
  element.setAttribute("aria-label", label);
  if (action) action(element);
  return element;
}

function setChildren(parent, children) {
  parent.replaceChildren(...children);
}

function formatDate(value) {
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) return "თარიღი უცნობია";
  const date = new Date(timestamp);
  return `${date.getDate()} ${georgianMonths[date.getMonth()]} ${date.getFullYear()}`;
}

function categoryColor(category, categories) {
  const index = categories.findIndex(item => item.id === category?.id);
  return categoryColors[(index < 0 ? 0 : index) % categoryColors.length];
}

function categoryPill(category, categories) {
  const pill = node("span", "category-pill");
  const dot = node("span", "category-color");
  dot.style.setProperty("--category-color", categoryColor(category, categories));
  pill.append(dot, document.createTextNode(category?.name || "კატეგორია"));
  return pill;
}

function dialogHeader(title, description = "") {
  const header = node("div", "dialog-header");
  const text = node("div");
  const heading = node("h2", "", title);
  heading.id = "dialog-title";
  text.append(heading);
  if (description) text.append(node("p", "", description));
  header.append(text, button("×", "icon-button dialog-close", null, "ფანჯრის დახურვა"));
  header.querySelector(".dialog-close").addEventListener("click", closeDialog);
  return header;
}

let dialog;
let dialogContent;
let toastRegion;
let currentFilter = { categoryId: null, favoritesOnly: false, query: "", sort: "updated-desc" };
let currentState;
let handlers;
let toastTimer;
let lastFocused;

function initializeUI(actions) {
  dialog = document.querySelector("#app-dialog");
  dialogContent = document.querySelector("#dialog-content");
  toastRegion = document.querySelector("#toast-region");
  handlers = actions;
  dialog.addEventListener("click", event => {
    if (event.target === dialog) closeDialog();
  });
  dialog.addEventListener("close", () => {
    lastFocused?.focus();
    lastFocused = null;
  });
  document.querySelector("#search-input").addEventListener("input", event => {
    currentFilter.query = event.target.value;
    renderPrompts();
  });
  document.querySelector("#all-filter").addEventListener("click", () => setFavorites(false));
  document.querySelector("#favorites-filter").addEventListener("click", () => setFavorites(true));
  document.querySelector("#sort-select").addEventListener("change", event => {
    currentFilter.sort = event.target.value;
    renderPrompts();
  });
  document.querySelector("#new-prompt-button").addEventListener("click", () => handlers.openPromptForm());
  document.querySelector("#top-new-prompt-button").addEventListener("click", () => handlers.openPromptForm());
  document.querySelector("#empty-create-button").addEventListener("click", () => handlers.openPromptForm());
  document.querySelector("#manage-categories-button").addEventListener("click", () => handlers.openCategories());
  document.querySelector("#export-button").addEventListener("click", handlers.exportData);
  document.querySelector("#import-button").addEventListener("click", () => document.querySelector("#import-file").click());
  document.querySelector("#import-file").addEventListener("change", event => handlers.importFile(event.target.files?.[0], event.target));
  document.querySelector("#mobile-menu-button").addEventListener("click", toggleDrawer);
  document.querySelector("#scrim").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      document.querySelector("#search-input").focus();
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === "n" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
      event.preventDefault();
      handlers.openPromptForm();
    }
  });
}

function toggleDrawer() {
  const open = !document.querySelector("#sidebar").classList.contains("is-open");
  document.querySelector("#sidebar").classList.toggle("is-open", open);
  document.querySelector("#scrim").hidden = !open;
  document.querySelector("#mobile-menu-button").setAttribute("aria-expanded", String(open));
}

function closeDrawer() {
  document.querySelector("#sidebar").classList.remove("is-open");
  document.querySelector("#scrim").hidden = true;
  document.querySelector("#mobile-menu-button").setAttribute("aria-expanded", "false");
}

function setFavorites(value) {
  currentFilter.favoritesOnly = value;
  document.querySelector("#all-filter").classList.toggle("is-active", !value);
  document.querySelector("#all-filter").setAttribute("aria-pressed", String(!value));
  document.querySelector("#favorites-filter").classList.toggle("is-active", value);
  document.querySelector("#favorites-filter").setAttribute("aria-pressed", String(value));
  renderPrompts();
}

function setCategoryFilter(categoryId) {
  currentFilter.categoryId = categoryId;
  currentFilter.favoritesOnly = false;
  setFavorites(false);
  closeDrawer();
}

function render(state) {
  currentState = state;
  renderCategoryNav();
  renderPrompts();
}

function renderCategoryNav() {
  const nav = document.querySelector("#category-nav");
  const allButton = button("", "nav-item", null, "ყველა პრომპტი");
  allButton.dataset.categoryId = "";
  allButton.append(node("span", "nav-icon", "▦"), node("span", "", "ყველა პრომპტი"));
  const allCount = node("span", "nav-count", String(currentState.prompts.length));
  allButton.append(allCount);
  allButton.classList.toggle("is-active", currentFilter.categoryId === null);
  allButton.addEventListener("click", () => {
    currentFilter.categoryId = null;
    setFavorites(false);
  });
  const items = [allButton];
  currentState.categories.forEach((category, index) => {
    const item = button("", "nav-item", null, `${category.name} კატეგორია`);
    const dot = node("span", "category-color");
    dot.style.setProperty("--category-color", categoryColors[index % categoryColors.length]);
    item.append(dot, node("span", "", category.name));
    item.append(node("span", "nav-count", String(currentState.prompts.filter(prompt => prompt.categoryId === category.id).length)));
    item.classList.toggle("is-active", currentFilter.categoryId === category.id);
    item.addEventListener("click", () => setCategoryFilter(category.id));
    items.push(item);
  });
  setChildren(nav, items);
}

function renderPrompts() {
  if (!currentState) return;
  const category = currentState.categories.find(item => item.id === currentFilter.categoryId);
  document.querySelector("#page-title").textContent = currentFilter.favoritesOnly ? "რჩეულები" : category?.name || "ყველა პრომპტი";
  document.querySelector("#page-eyebrow").textContent = currentFilter.favoritesOnly ? "შენახული ფავორიტები" : category ? "კატეგორია" : "თქვენი სივრცე";
  document.querySelector("#page-subtitle").textContent = currentFilter.favoritesOnly
    ? "შენი გამორჩეული პრომპტები ერთ ადგილას."
    : category ? `${category.name} კატეგორიის პრომპტები.` : "შეინახე იდეები ერთ მოწესრიგებულ სივრცეში.";
  const prompts = filterAndSortPrompts(currentState.prompts, currentState.categories, currentFilter);
  document.querySelector("#results-meta").textContent = prompts.length
    ? `${prompts.length} ${prompts.length === 1 ? "პრომპტი" : "პრომპტი"}`
    : "";
  const grid = document.querySelector("#prompt-grid");
  setChildren(grid, prompts.map(prompt => renderCard(prompt)));
  const empty = document.querySelector("#empty-state");
  empty.hidden = prompts.length > 0;
  grid.hidden = prompts.length === 0;
  const isSearching = currentFilter.query.trim() || currentFilter.favoritesOnly || currentFilter.categoryId;
  document.querySelector("#empty-title").textContent = isSearching ? "შედეგები ვერ მოიძებნა" : "აქ ჯერ არაფერია";
  document.querySelector("#empty-description").textContent = isSearching
    ? "სცადე სხვა საძიებო სიტყვა ან შეცვალე ფილტრი."
    : "შექმენი პირველი პრომპტი და შეინახე შენი კარგი იდეები.";
  document.querySelector("#empty-create-button").hidden = Boolean(isSearching);
}

function renderCard(prompt) {
  const category = currentState.categories.find(item => item.id === prompt.categoryId);
  const card = node("article", "prompt-card");
  const top = node("div", "card-top");
  top.append(categoryPill(category, currentState.categories));
  const actions = node("div", "card-actions");
  const favorite = button(prompt.favorite ? "♥" : "♡", `icon-button favorite-button${prompt.favorite ? " is-favorite" : ""}`, null, prompt.favorite ? "რჩეულებიდან ამოღება" : "რჩეულებში დამატება");
  favorite.addEventListener("click", () => handlers.toggleFavorite(prompt.id));
  const duplicate = button("⧉", "icon-button", null, "პრომპტის დუბლირება");
  duplicate.addEventListener("click", () => handlers.duplicatePrompt(prompt.id));
  const edit = button("✎", "icon-button", null, "პრომპტის რედაქტირება");
  edit.addEventListener("click", () => handlers.openPromptForm(prompt));
  const remove = button("×", "icon-button", null, "პრომპტის წაშლა");
  remove.addEventListener("click", () => handlers.deletePrompt(prompt.id));
  actions.append(favorite, duplicate, edit, remove);
  top.append(actions);
  const title = node("h2", "card-title", prompt.title);
  const excerpt = node("p", "card-excerpt", prompt.text || "პრომპტის ტექსტი არ არის დამატებული.");
  const tags = node("div", "card-tags");
  prompt.tags.slice(0, 4).forEach(tag => tags.append(node("span", "tag-chip", `#${tag}`)));
  const footer = node("div", "card-footer");
  footer.append(node("span", "", `განახლდა ${formatDate(prompt.updatedAt)}`));
  const open = button("ნახვა →", "card-open");
  open.addEventListener("click", () => handlers.openPromptDetails(prompt));
  footer.append(open);
  card.append(top, title, excerpt, tags, footer);
  return card;
}

function openDialog(content, focusSelector = "input, textarea, select, button") {
  lastFocused = document.activeElement;
  dialogContent.replaceChildren(content);
  if (!dialog.open) dialog.showModal();
  requestAnimationFrame(() => dialog.querySelector(focusSelector)?.focus());
}

function closeDialog() {
  if (dialog?.open) dialog.close();
}

function toast(message, error = false) {
  const item = node("div", `toast${error ? " is-error" : ""}`, message);
  toastRegion.append(item);
  if (toastRegion.children.length > 3) toastRegion.firstElementChild.remove();
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => item.remove(), 3700);
}

function makeField(labelText, control, hint = "") {
  const wrapper = node("div", "field");
  const label = node("label", "", labelText);
  label.htmlFor = control.id;
  wrapper.append(label, control);
  if (hint) wrapper.append(node("span", "field-hint", hint));
  return wrapper;
}

function makeSelect(id, options, selected, placeholder = "აირჩიე") {
  const select = node("select");
  select.id = id;
  const first = node("option", "", placeholder);
  first.value = "";
  select.append(first);
  options.forEach(option => {
    const entry = node("option", "", option.label);
    entry.value = option.value;
    select.append(entry);
  });
  select.value = selected || "";
  return select;
}

function renderPromptForm(prompt, onSave) {
  const isEditing = Boolean(prompt);
  const content = node("div");
  content.append(dialogHeader(isEditing ? "პრომპტის რედაქტირება" : "ახალი პრომპტი", "შეინახე შენი პრომპტი და საჭირო დეტალები."));
  const form = node("form", "form-stack");
  form.noValidate = true;
  const titleInput = node("input");
  titleInput.id = "prompt-title";
  titleInput.name = "title";
  titleInput.maxLength = 120;
  titleInput.required = true;
  titleInput.placeholder = "მაგ. პროდუქტის აღწერის გენერაცია";
  titleInput.value = prompt?.title || "";
  form.append(makeField("სათაური *", titleInput));

  const textInput = node("textarea");
  textInput.id = "prompt-text";
  textInput.name = "text";
  textInput.required = true;
  textInput.placeholder = "ჩაწერე პრომპტი…";
  textInput.value = prompt?.text || "";
  form.append(makeField("პრომპტის ტექსტი *", textInput));

  const categorySelect = makeSelect("prompt-category", currentState.categories.map(category => ({ value: category.id, label: category.name })), prompt?.categoryId);
  categorySelect.required = true;
  form.append(makeField("კატეგორია *", categorySelect));
  const parameterGrid = node("div", "parameter-grid");
  parameterGrid.setAttribute("aria-label", "კატეგორიის პარამეტრები");
  form.append(parameterGrid);

  const tagsInput = node("input");
  tagsInput.id = "prompt-tags";
  tagsInput.placeholder = "იდეა, მარკეტინგი, სოციალური მედია";
  tagsInput.value = prompt?.tags?.join(", ") || "";
  form.append(makeField("ტეგები", tagsInput, "ტეგები გამოყავი მძიმით."));
  const favoriteLabel = node("label", "check-field");
  const favoriteInput = node("input");
  favoriteInput.type = "checkbox";
  favoriteInput.checked = Boolean(prompt?.favorite);
  favoriteLabel.append(favoriteInput, node("span", "", "რჩეულებში დამატება"));
  form.append(favoriteLabel);

  const actions = node("div", "dialog-actions");
  actions.append(button("გაუქმება", "secondary-button", element => element.addEventListener("click", closeDialog)));
  const submit = button(isEditing ? "ცვლილებების შენახვა" : "პრომპტის შენახვა", "primary-button");
  submit.type = "submit";
  actions.append(submit);
  form.append(actions);

  const renderParameters = () => {
    const selectedCategory = currentState.categories.find(category => category.id === categorySelect.value);
    const priorValues = new Map([...parameterGrid.querySelectorAll("[data-parameter-id]")].map(control => [control.dataset.parameterId, control.value]));
    const fields = (selectedCategory?.parameters || []).map(parameter => {
      let control;
      const value = priorValues.has(parameter.id) ? priorValues.get(parameter.id) : prompt?.parameterValues?.[parameter.id] || "";
      if (parameter.type === "select") {
        control = makeSelect(`parameter-${parameter.id}`, parameter.options.map(option => ({ value: option, label: option })), value, "აირჩიე ვარიანტი");
      } else {
        control = node(parameter.type === "number" ? "input" : "input");
        control.type = parameter.type === "number" ? "number" : "text";
        control.id = `parameter-${parameter.id}`;
        control.value = value;
        if (parameter.type === "number") control.step = "any";
      }
      control.dataset.parameterId = parameter.id;
      return makeField(parameter.name, control);
    });
    setChildren(parameterGrid, fields);
  };
  categorySelect.addEventListener("change", renderParameters);
  renderParameters();

  form.addEventListener("submit", event => {
    event.preventDefault();
    const title = titleInput.value.trim();
    if (!title || !textInput.value.trim() || !categorySelect.value) {
      toast("შეავსე სათაური, პრომპტის ტექსტი და კატეგორია.", true);
      (!title ? titleInput : !textInput.value.trim() ? textInput : categorySelect).focus();
      return;
    }
    const parameterValues = {};
    parameterGrid.querySelectorAll("[data-parameter-id]").forEach(control => {
      if (control.value.trim()) parameterValues[control.dataset.parameterId] = control.value.trim();
    });
    onSave({
      title,
      text: textInput.value.trim(),
      categoryId: categorySelect.value,
      parameterValues,
      tags: tagsInput.value.split(","),
      favorite: favoriteInput.checked
    });
  });
  content.append(form);
  openDialog(content, "#prompt-title");
}

function renderPromptDetails(prompt, actions) {
  const content = node("div");
  content.append(dialogHeader(prompt.title, `${currentState.categories.find(item => item.id === prompt.categoryId)?.name || "კატეგორია"} · განახლდა ${formatDate(prompt.updatedAt)}`));
  const text = node("div", "detail-prompt-text", prompt.text);
  content.append(text);
  const category = currentState.categories.find(item => item.id === prompt.categoryId);
  const parameters = (category?.parameters || []).filter(parameter => prompt.parameterValues[parameter.id]);
  if (parameters.length) {
    const section = node("section", "detail-section");
    section.append(node("h3", "", "პარამეტრები"));
    const list = node("dl", "detail-parameters");
    parameters.forEach(parameter => {
      const entry = node("div", "detail-parameter");
      entry.append(node("dt", "", parameter.name), node("dd", "", prompt.parameterValues[parameter.id]));
      list.append(entry);
    });
    section.append(list);
    content.append(section);
  }
  if (prompt.tags.length) {
    const section = node("section", "detail-section");
    section.append(node("h3", "", "ტეგები"));
    const tags = node("div", "card-tags");
    prompt.tags.forEach(tag => tags.append(node("span", "tag-chip", `#${tag}`)));
    section.append(tags);
    content.append(section);
  }
  const dates = node("div", "detail-dates");
  dates.append(node("span", "", `შექმნილია ${formatDate(prompt.createdAt)}`), node("span", "", `განახლდა ${formatDate(prompt.updatedAt)}`));
  content.append(dates);
  const footer = node("div", "dialog-actions");
  footer.append(button("დახურვა", "secondary-button", element => element.addEventListener("click", closeDialog)));
  footer.append(button("კოპირება", "quiet-button", element => element.addEventListener("click", () => actions.copyPrompt(prompt))));
  footer.append(button("რედაქტირება", "primary-button", element => element.addEventListener("click", () => actions.editPrompt(prompt))));
  footer.append(button("წაშლა", "danger-button", element => element.addEventListener("click", () => actions.deletePrompt(prompt))));
  content.append(footer);
  openDialog(content, ".dialog-close");
}

function renderCategories(onAdd, onRename, onDelete, onParameters) {
  const content = node("div");
  content.append(dialogHeader("კატეგორიების მართვა", "დაამატე, გადაარქვი ან მართე յուրաքանչյուր კატეგორიის პარამეტრები."));
  const list = node("div", "list-stack");
  currentState.categories.forEach(category => {
    const row = node("div", "list-row");
    const main = node("div", "list-row-main");
    main.append(node("div", "list-row-title", category.name), node("div", "list-row-meta", `${currentState.prompts.filter(prompt => prompt.categoryId === category.id).length} პრომპტი · ${category.parameters.length} პარამეტრი`));
    const rowActions = node("div", "list-row-actions");
    rowActions.append(button("პარამეტრები", "quiet-button", element => element.addEventListener("click", () => onParameters(category)), "პარამეტრების მართვა"));
    rowActions.append(button("✎", "icon-button", element => element.addEventListener("click", () => onRename(category)), `${category.name} — სახელის შეცვლა`));
    rowActions.append(button("×", "icon-button", element => element.addEventListener("click", () => onDelete(category)), `${category.name} — წაშლა`));
    row.append(main, rowActions);
    list.append(row);
  });
  content.append(list);
  const addForm = node("form", "inline-edit");
  const input = node("input");
  input.placeholder = "ახალი კატეგორიის სახელი";
  input.setAttribute("aria-label", "ახალი კატეგორიის სახელი");
  const submit = button("დამატება", "secondary-button");
  submit.type = "submit";
  addForm.append(input, submit);
  addForm.addEventListener("submit", event => {
    event.preventDefault();
    onAdd(input.value);
  });
  content.append(addForm);
  openDialog(content, ".inline-edit input");
}

function renderRenameCategory(category, onSave) {
  const content = node("div");
  content.append(dialogHeader("კატეგორიის სახელის შეცვლა"));
  const form = node("form", "form-stack");
  const input = node("input");
  input.id = "rename-category";
  input.value = category.name;
  input.maxLength = 50;
  form.append(makeField("კატეგორიის სახელი", input));
  const footer = node("div", "dialog-actions");
  footer.append(button("გაუქმება", "secondary-button", element => element.addEventListener("click", closeDialog)));
  const submit = button("შენახვა", "primary-button");
  submit.type = "submit";
  footer.append(submit);
  form.append(footer);
  form.addEventListener("submit", event => { event.preventDefault(); onSave(input.value); });
  content.append(form);
  openDialog(content, "#rename-category");
}

function renderDeleteCategory(category, onDelete) {
  const count = currentState.prompts.filter(prompt => prompt.categoryId === category.id).length;
  const content = node("div");
  content.append(dialogHeader("კატეგორიის წაშლა", "ეს მოქმედება ბიბლიოთეკას შეცვლის."));
  const message = node("div", "confirm-copy", count
    ? `„${category.name}“ კატეგორიაში ${count} პრომპტია. აირჩიე, გადაიტანო ისინი სხვა კატეგორიაში თუ წაშალო პრომპტებთან ერთად.`
    : `ნამდვილად გსურს „${category.name}“ კატეგორიის წაშლა?`);
  content.append(message);
  let moveSelect;
  if (count) {
    moveSelect = makeSelect("move-category", currentState.categories
      .filter(item => item.id !== category.id)
      .map(item => ({ value: item.id, label: item.name })), "");
    const field = node("label", "move-select");
    field.htmlFor = moveSelect.id;
    field.append(document.createTextNode("პромპტების გადასატანი კატეგორია"), moveSelect);
    content.append(field);
  }
  const actions = node("div", "dialog-actions");
  actions.append(button("გაუქმება", "secondary-button", element => element.addEventListener("click", closeDialog)));
  if (count) {
    const move = button("გადატანა და წაშლა", "primary-button");
    move.disabled = currentState.categories.length < 2;
    move.addEventListener("click", () => {
      if (!moveSelect.value) { toast("გადატანისთვის აირჩიე კატეგორია.", true); moveSelect.focus(); return; }
      onDelete(moveSelect.value);
    });
    actions.append(move, button("წაშლა პრომპტებიანად", "danger-button", element => element.addEventListener("click", () => onDelete(null))));
  } else {
    actions.append(button("კატეგორიის წაშლა", "danger-button", element => element.addEventListener("click", () => onDelete(null))));
  }
  content.append(actions);
  openDialog(content, ".dialog-close");
}

function renderParameters(category, onSave, onEdit, onDelete) {
  const content = node("div");
  content.append(dialogHeader(`${category.name} — პარამეტრები`, "დაამატე ველები, რომლებიც ამ კატეგორიის პრომპტებს შეეფერება."));
  const list = node("div", "list-stack");
  category.parameters.forEach(parameter => {
    const row = node("div", "parameter-row");
    row.append(node("div", "param-name", parameter.name));
    row.append(node("div", "param-type", { text: "მოკლე ტექსტი", number: "რიცხვი", select: "ჩამოსაშლელი სია" }[parameter.type]));
    row.append(node("div", "param-options", parameter.type === "select" ? parameter.options.join(", ") : ""));
    const controls = node("div");
    controls.append(button("✎", "icon-button", element => element.addEventListener("click", () => onEdit(category, parameter)), "პარამეტრის რედაქტირება"));
    controls.append(button("×", "icon-button", element => element.addEventListener("click", () => onDelete(category, parameter)), "პარამეტრის წაშლა"));
    row.append(controls);
    list.append(row);
  });
  if (!category.parameters.length) list.append(node("p", "field-hint", "ამ კატეგორიას პარამეტრები ჯერ არ აქვს."));
  content.append(list);
  const editor = node("div", "parameter-editor");
  const header = node("div", "parameter-editor-header");
  const headerText = node("div");
  headerText.append(node("h3", "", "ახალი პარამეტრი"), node("p", "", "აირჩიე ტიპი და შეინახე."));
  header.append(headerText);
  editor.append(header);
  const form = node("form", "form-stack");
  const nameInput = node("input");
  nameInput.id = "parameter-name";
  nameInput.placeholder = "მაგ. ტონი";
  form.append(makeField("სახელი", nameInput));
  const typeSelect = makeSelect("parameter-type", [
    { value: "text", label: "მოკლე ტექსტი" },
    { value: "number", label: "რიცხვი" },
    { value: "select", label: "ჩამოსაშლელი სია" }
  ], "text");
  form.append(makeField("ტიპი", typeSelect));
  const optionsInput = node("input");
  optionsInput.id = "parameter-options";
  optionsInput.placeholder = "მაგ. მეგობრული, საქმიანი, კრეატიული";
  const optionsField = makeField("ვარიანტები", optionsInput, "ვარიანტები გამოყავი მძიმით.");
  optionsField.hidden = true;
  form.append(optionsField);
  typeSelect.addEventListener("change", () => { optionsField.hidden = typeSelect.value !== "select"; });
  const footer = node("div", "dialog-actions");
  const submit = button("პარამეტრის დამატება", "primary-button");
  submit.type = "submit";
  footer.append(submit);
  form.append(footer);
  form.addEventListener("submit", event => {
    event.preventDefault();
    onSave(category, { name: nameInput.value, type: typeSelect.value, options: optionsInput.value.split(",") });
  });
  editor.append(form);
  content.append(editor);
  openDialog(content, "#parameter-name");
}

function renderEditParameter(category, parameter, onSave) {
  const content = node("div");
  content.append(dialogHeader("პარამეტრის რედაქტირება", category.name));
  const form = node("form", "form-stack");
  const nameInput = node("input");
  nameInput.id = "parameter-name-edit";
  nameInput.value = parameter.name;
  form.append(makeField("სახელი", nameInput));
  const typeSelect = makeSelect("parameter-type-edit", [
    { value: "text", label: "მოკლე ტექსტი" },
    { value: "number", label: "რიცხვი" },
    { value: "select", label: "ჩამოსაშლელი სია" }
  ], parameter.type);
  form.append(makeField("ტიპი", typeSelect));
  const optionsInput = node("input");
  optionsInput.id = "parameter-options-edit";
  optionsInput.value = parameter.options.join(", ");
  const optionsField = makeField("ვარიანტები", optionsInput, "ვარიანტები გამოყავი მძიმით.");
  optionsField.hidden = parameter.type !== "select";
  form.append(optionsField);
  typeSelect.addEventListener("change", () => { optionsField.hidden = typeSelect.value !== "select"; });
  const footer = node("div", "dialog-actions");
  footer.append(button("გაუქმება", "secondary-button", element => element.addEventListener("click", () => onSave(null))));
  const submit = button("ცვლილებების შენახვა", "primary-button");
  submit.type = "submit";
  footer.append(submit);
  form.append(footer);
  form.addEventListener("submit", event => {
    event.preventDefault();
    onSave({ name: nameInput.value, type: typeSelect.value, options: optionsInput.value.split(",") });
  });
  content.append(form);
  openDialog(content, "#parameter-name-edit");
}

window.PromptlyUI = {
  initializeUI, render, renderCategories, renderDeleteCategory, renderEditParameter,
  renderParameters, renderPromptDetails, renderPromptForm, renderRenameCategory,
  setCategoryFilter, closeDialog, toast
};
})();
