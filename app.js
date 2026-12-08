(function () {
const { parseImport } = window.PromptlyStorage;
const {
  addCategory, deleteCategory, deleteParameter, deletePrompt, duplicatePrompt,
  getInitialWarning, getState, initializeState, renameCategory, replaceAllData,
  saveParameter, savePrompt, subscribe, toggleFavorite
} = window.PromptlyState;
const {
  closeDialog, initializeUI, render, renderCategories, renderDeleteCategory,
  renderEditParameter, renderParameters, renderPromptDetails, renderPromptForm,
  renderRenameCategory, setCategoryFilter, toast
} = window.PromptlyUI;

initializeState();

function safely(action) {
  try {
    return action();
  } catch (error) {
    toast(error.message || "მოქმედება ვერ შესრულდა.", true);
    return null;
  }
}

async function copyPrompt(prompt) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(prompt.text);
    } else {
      copyWithSelection(prompt.text);
    }
    toast("პრომპტი დაკოპირდა.");
  } catch (error) {
    try {
      copyWithSelection(prompt.text);
      toast("პრომპტი დაკოპირდა.");
    } catch (fallbackError) {
      toast(`კოპირება ვერ მოხერხდა: ${fallbackError.message || error.message}`, true);
    }
  }
}

function copyWithSelection(text) {
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.append(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  if (!copied) throw new Error("ბრაუზერმა კოპირება არ დაუშვა.");
}

function openPromptForm(prompt = null) {
  renderPromptForm(prompt, input => safely(() => {
    savePrompt(input, prompt?.id || null);
    closeDialog();
    toast(prompt ? "პრომპტი განახლდა." : "პრომპტი შენახულია.");
  }));
}

function openCategories() {
  renderCategories(
    name => safely(() => { addCategory(name); toast("კატეგორია დაემატა."); openCategories(); }),
    category => renderRenameCategory(category, name => safely(() => {
      renameCategory(category.id, name);
      toast("კატეგორიის სახელი განახლდა.");
      openCategories();
    })),
    category => renderDeleteCategory(category, moveToId => safely(() => {
      deleteCategory(category.id, moveToId);
      setCategoryFilter(null);
      toast(moveToId ? "კატეგორია წაიშალა და პრომპტები გადაიტანა." : "კატეგორია და მისი პრომპტები წაიშალა.");
      openCategories();
    })),
    category => openParameters(category)
  );
}

function openParameters(category) {
  const current = getState().categories.find(item => item.id === category.id);
  if (!current) return openCategories();
  renderParameters(
    current,
    (selected, input) => safely(() => { saveParameter(selected.id, input); toast("პარამეტრი დაემატა."); openParameters(selected); }),
    (selected, parameter) => renderEditParameter(selected, parameter, input => {
      if (!input) return openParameters(selected);
      safely(() => { saveParameter(selected.id, input, parameter.id); toast("პարამეტრი განახლდა."); openParameters(selected); });
    }),
    (selected, parameter) => {
      if (!window.confirm(`წაშალო „${parameter.name}“ პარამეტრი? ის ამ კატეგორიის პრომპტებიდანაც ამოიშლება.`)) return;
      safely(() => { deleteParameter(selected.id, parameter.id); toast("პարამეტრი წაიშალა."); openParameters(selected); });
    }
  );
}

function openPromptDetails(prompt) {
  renderPromptDetails(prompt, {
    copyPrompt,
    editPrompt: selected => openPromptForm(selected),
    deletePrompt: selected => {
      if (!window.confirm(`ნამდვილად გსურს „${selected.title}“ პრომპტის წაშლა?`)) return;
      safely(() => {
        deletePrompt(selected.id);
        closeDialog();
        toast("პრომპტი წაიშალა.");
      });
    }
  });
}

function exportData() {
  const data = getState();
  const file = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `promptly-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("მონაცემების ასლი ჩამოიტვირთა.");
}

async function importFile(file, input) {
  if (!file) return;
  try {
    const parsed = parseImport(await file.text());
    const approved = window.confirm(`იმპორტში არის ${parsed.categories.length} კატეგორია და ${parsed.prompts.length} პრომპტი. არსებული ბიბლიოთეკა სრულად ჩანაცვლდება. გააგრძელო?`);
    if (!approved) return;
    replaceAllData(parsed);
    toast("მონაცემები წარმატებით შემოვიდა.");
  } catch (error) {
    toast(`იმპორტი ვერ შესრულდა: ${error.message}`, true);
  } finally {
    input.value = "";
  }
}

initializeUI({
  openPromptForm,
  openCategories,
  openPromptDetails,
  toggleFavorite: id => safely(() => { toggleFavorite(id); }),
  duplicatePrompt: id => safely(() => { duplicatePrompt(id); toast("პრომპტი დუბლირდა."); }),
  deletePrompt: id => {
    const prompt = getState().prompts.find(item => item.id === id);
    if (!prompt || !window.confirm(`ნამდვილად გსურს „${prompt.title}“ პრომპტის წაშლა?`)) return;
    safely(() => { deletePrompt(id); toast("პრომპტი წაიშალა."); });
  },
  exportData,
  importFile
});

render(getState());
subscribe(render);

const warning = getInitialWarning();
if (warning) toast(warning, true);
})();
