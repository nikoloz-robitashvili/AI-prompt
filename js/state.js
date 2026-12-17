(function () {
const { cacheData, createDefaultData, readData, writeData } = window.PromptlyStorage;

let data;
let warning;
const listeners = new Set();

function initializeState() {
  const result = readData();
  data = result.data;
  warning = result.warning;
}

function getState() {
  if (!data) initializeState();
  return data;
}

function getInitialWarning() {
  return warning || "";
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function commit(next) {
  writeData(next);
  data = next;
  listeners.forEach(listener => listener(data));
}

function makeId(prefix) {
  return `${prefix}-${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
}

function savePrompt(input, id = null) {
  const current = getState();
  if (!current.categories.some(category => category.id === input.categoryId)) throw new Error("არჩეული კატეგორია აღარ არსებობს.");
  const now = new Date().toISOString();
  const existing = id ? current.prompts.find(prompt => prompt.id === id) : null;
  const prompt = {
    id: existing ? existing.id : makeId("prompt"),
    title: input.title.trim(),
    text: input.text,
    categoryId: input.categoryId,
    parameterValues: { ...input.parameterValues },
    tags: [...new Set(input.tags.map(tag => tag.trim()).filter(Boolean))],
    favorite: Boolean(input.favorite),
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now
  };
  const prompts = existing ? current.prompts.map(item => item.id === id ? prompt : item) : [...current.prompts, prompt];
  commit({ ...current, prompts });
  return prompt;
}

function deletePrompt(id) {
  const current = getState();
  commit({ ...current, prompts: current.prompts.filter(prompt => prompt.id !== id) });
}

function duplicatePrompt(id) {
  const prompt = getState().prompts.find(item => item.id === id);
  if (!prompt) throw new Error("პრომპტი ვერ მოიძებნა.");
  return savePrompt({ ...prompt, title: `${prompt.title} — ასლი` });
}

function toggleFavorite(id) {
  const prompt = getState().prompts.find(item => item.id === id);
  if (!prompt) throw new Error("პრომპტი ვერ მოიძებნა.");
  return savePrompt({ ...prompt, favorite: !prompt.favorite }, id);
}

function addCategory(name) {
  const current = getState();
  const normalized = name.trim();
  if (!normalized) throw new Error("კატეგორიის სახელი ცარიელი ვერ იქნება.");
  if (current.categories.some(item => item.name.toLocaleLowerCase() === normalized.toLocaleLowerCase())) {
    throw new Error("ასეთი კატეგორია უკვე არსებობს.");
  }
  const category = { id: makeId("category"), name: normalized, parameters: [] };
  commit({ ...current, categories: [...current.categories, category] });
  return category;
}

function renameCategory(id, name) {
  const current = getState();
  const normalized = name.trim();
  if (!normalized) throw new Error("კატეგორიის სახელი ცარიელი ვერ იქნება.");
  if (current.categories.some(item => item.id !== id && item.name.toLocaleLowerCase() === normalized.toLocaleLowerCase())) {
    throw new Error("ასეთი კატეგორია უკვე არსებობს.");
  }
  commit({ ...current, categories: current.categories.map(item => item.id === id ? { ...item, name: normalized } : item) });
}

function deleteCategory(id, moveToId = null) {
  const current = getState();
  if (moveToId && !current.categories.some(item => item.id === moveToId)) throw new Error("სამიზნე კატეგორია ვერ მოიძებნა.");
  const prompts = current.prompts
    .filter(prompt => prompt.categoryId !== id || moveToId)
    .map(prompt => prompt.categoryId === id && moveToId
      ? { ...prompt, categoryId: moveToId, parameterValues: {}, updatedAt: new Date().toISOString() }
      : prompt);
  commit({ ...current, categories: current.categories.filter(category => category.id !== id), prompts });
}

function saveParameter(categoryId, input, parameterId = null) {
  const current = getState();
  const category = current.categories.find(item => item.id === categoryId);
  if (!category) throw new Error("კატეგორია ვერ მოიძებნა.");
  const name = input.name.trim();
  if (!name) throw new Error("პარამეტრის სახელი ცარიელი ვერ იქნება.");
  if (category.parameters.some(item => item.id !== parameterId && item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    throw new Error("ასეთი პარამეტრი უკვე არსებობს.");
  }
  const parameter = {
    id: parameterId || makeId("parameter"),
    name,
    type: input.type,
    options: input.type === "select" ? [...new Set(input.options.map(option => option.trim()).filter(Boolean))] : []
  };
  if (parameter.type === "select" && parameter.options.length === 0) throw new Error("ჩამოსაშლელი სიისთვის მინიმუმ ერთი ვარიანტი დაამატე.");
  const parameters = parameterId
    ? category.parameters.map(item => item.id === parameterId ? parameter : item)
    : [...category.parameters, parameter];
  let prompts = current.prompts;
  if (parameterId) {
    prompts = prompts.map(prompt => {
      if (prompt.categoryId !== categoryId || !prompt.parameterValues[parameterId]) return prompt;
      const currentValue = prompt.parameterValues[parameterId];
      const invalidSelect = parameter.type === "select" && !parameter.options.includes(currentValue);
      const invalidNumber = parameter.type === "number" && !Number.isFinite(Number(currentValue));
      return invalidSelect || invalidNumber
        ? { ...prompt, parameterValues: { ...prompt.parameterValues, [parameterId]: "" } }
        : prompt;
    });
  }
  commit({
    ...current,
    categories: current.categories.map(item => item.id === categoryId ? { ...item, parameters } : item),
    prompts
  });
  return parameter;
}

function deleteParameter(categoryId, parameterId) {
  const current = getState();
  commit({
    ...current,
    categories: current.categories.map(category => category.id === categoryId
      ? { ...category, parameters: category.parameters.filter(parameter => parameter.id !== parameterId) }
      : category),
    prompts: current.prompts.map(prompt => {
      if (prompt.categoryId !== categoryId || !(parameterId in prompt.parameterValues)) return prompt;
      const parameterValues = { ...prompt.parameterValues };
      delete parameterValues[parameterId];
      return { ...prompt, parameterValues };
    })
  });
}

function replaceAllData(next) {
  commit(next);
}

function hydrateData(next) {
  cacheData(next);
  data = next;
  listeners.forEach(listener => listener(data));
}

function resetToDefaults() {
  commit(createDefaultData());
}

window.PromptlyState = {
  initializeState, getState, getInitialWarning, subscribe, savePrompt, deletePrompt,
  duplicatePrompt, toggleFavorite, addCategory, renameCategory, deleteCategory,
  saveParameter, deleteParameter, replaceAllData, hydrateData, resetToDefaults
};
})();
