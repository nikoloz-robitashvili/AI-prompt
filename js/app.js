(function () {
const {
  createDefaultData, getSupabaseClient, hasCompletedLegacyMigration,
  loadCloudData, markLegacyMigrationComplete, parseImport, readData,
  readUserCache, setUserId, uploadData
} = window.PromptlyStorage;
const {
  addCategory, deleteCategory, deleteParameter, deletePrompt, duplicatePrompt,
  getInitialWarning, getState, hydrateData, initializeState, renameCategory,
  replaceAllData, saveParameter, savePrompt, subscribe, toggleFavorite
} = window.PromptlyState;
const {
  closeDialog, initializeUI, render, renderCategories, renderDeleteCategory,
  renderEditParameter, renderParameters, renderPromptDetails, renderPromptForm,
  renderRenameCategory, setCategoryFilter, toast
} = window.PromptlyUI;

initializeState();
const legacyResult = readData();
const legacyData = legacyResult.data;
const defaultData = createDefaultData();
const legacyHasLibrary = legacyResult.hasStoredData &&
  (legacyData.prompts.length > 0 || JSON.stringify(legacyData.categories) !== JSON.stringify(defaultData.categories));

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

const authScreen = document.querySelector("#auth-screen");
const appShell = document.querySelector("#app-shell");
const authForm = document.querySelector("#auth-form");
const authMessage = document.querySelector("#auth-message");
const authSubmit = document.querySelector("#auth-submit");
const authModeButton = document.querySelector("#auth-mode-button");
const passwordInput = document.querySelector("#auth-password");
const accountEmail = document.querySelector("#account-email");
const client = getSupabaseClient();
let creatingAccount = false;
let handledUserId = null;
let sessionVersion = 0;

function setAuthMessage(message, error = false) {
  authMessage.textContent = message;
  authMessage.classList.toggle("is-error", error);
}

authModeButton.addEventListener("click", () => {
  creatingAccount = !creatingAccount;
  authSubmit.textContent = creatingAccount ? "ანგარიშის შექმნა" : "შესვლა";
  authModeButton.textContent = creatingAccount
    ? "უკვე გაქვს ანგარიში? შედი"
    : "ანგარიში არ გაქვს? დარეგისტრირდი";
  passwordInput.autocomplete = creatingAccount ? "new-password" : "current-password";
  setAuthMessage("");
});

authForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!client) {
    setAuthMessage("Supabase ჯერ არ არის კონფიგურირებული. შეამოწმე js/config.js.", true);
    return;
  }
  authSubmit.disabled = true;
  setAuthMessage("");
  try {
    const credentials = {
      email: document.querySelector("#auth-email").value.trim(),
      password: passwordInput.value
    };
    const result = creatingAccount
      ? await client.auth.signUp(credentials)
      : await client.auth.signInWithPassword(credentials);
    if (result.error) throw result.error;
    if (creatingAccount && !result.data.session) {
      setAuthMessage("ანგარიში შეიქმნა. შესვლამდე დაადასტურე ელფოსტა.");
    } else {
      await activateSession(result.data.session);
    }
  } catch (error) {
    setAuthMessage(`ავტორიზაცია ვერ შესრულდა: ${error.message}`, true);
  } finally {
    authSubmit.disabled = false;
  }
});

async function activateSession(session) {
  const user = session?.user || null;
  const userId = user?.id || null;
  if (userId === handledUserId) return;
  handledUserId = userId;
  const currentVersion = ++sessionVersion;
  setUserId(userId);

  if (!userId) {
    appShell.hidden = true;
    authScreen.hidden = false;
    accountEmail.textContent = "";
    setAuthMessage("");
    return;
  }

  authScreen.hidden = true;
  appShell.hidden = false;
  appShell.setAttribute("inert", "");
  accountEmail.textContent = user.email || "";
  const userCache = readUserCache(userId);
  const hasMigrated = hasCompletedLegacyMigration();
  const migrationData = userCache.hasStoredData
    ? userCache.data
    : !hasMigrated && legacyHasLibrary ? legacyData : null;
  hydrateData(migrationData || createDefaultData(), false);
  if (userCache.warning) toast(userCache.warning, true);

  try {
    const cloud = await loadCloudData();
    if (currentVersion !== sessionVersion) return;
    if (cloud.isEmpty) {
      if (migrationData) {
        const shouldUpload = window.confirm(
          `ღრუბელი ცარიელია. ატვირთო ამ მოწყობილობაზე არსებული ${migrationData.categories.length} კატეგორია და ${migrationData.prompts.length} პრომპტი?`
        );
        if (shouldUpload) {
          await uploadData(userId, migrationData);
          if (currentVersion !== sessionVersion) return;
          hydrateData(migrationData);
          toast("მონაცემები ღრუბელში აიტვირთა.");
        } else {
          hydrateData(createDefaultData(), false);
        }
      } else {
        hydrateData(createDefaultData(), false);
      }
    } else {
      hydrateData(cloud.data);
      toast("მონაცემები ღრუბლიდან ჩაიტვირთა.");
    }
    if (!hasMigrated) markLegacyMigrationComplete();
    if (currentVersion === sessionVersion) appShell.removeAttribute("inert");
  } catch (error) {
    if (currentVersion === sessionVersion) {
      appShell.removeAttribute("inert");
      toast(`ღრუბლიდან მონაცემების ჩატვირთვა ვერ მოხერხდა. ნაჩვენებია ამ მოწყობილობის ასლი. ${error.message}`, true);
    }
  }
}

document.querySelector("#sign-out-button").addEventListener("click", async () => {
  try {
    const { error } = await client.auth.signOut();
    if (error) throw error;
    await activateSession(null);
  } catch (error) {
    toast(`გასვლა ვერ მოხერხდა: ${error.message}`, true);
  }
});

window.addEventListener("promptly:sync-error", event => toast(event.detail.message, true));
window.addEventListener("offline", () => toast("ინტერნეტი გაითიშა. ცვლილებები ამ მოწყობილობაზე შენარჩუნდება.", true));
window.addEventListener("online", () => {
  toast("ინტერნეტი აღდგა.");
  window.PromptlyStorage.syncCurrentData(getState());
});

if (!client) {
  authSubmit.disabled = true;
  authModeButton.disabled = true;
  setAuthMessage("Supabase ჯერ არ არის კონფიგურირებული. შეავსე URL და anon key js/config.js-ში.", true);
} else {
  client.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => activateSession(session), 0);
  });
  client.auth.getSession().then(({ data, error }) => {
    if (error) throw error;
    return activateSession(data.session);
  }).catch(error => {
    setAuthMessage(`სესიის შემოწმება ვერ მოხერხდა: ${error.message}`, true);
  });
}
})();
