(function () {
const STORAGE_KEY = "promptly-library-v1";
const LEGACY_MIGRATION_KEY = "promptly-library-legacy-migrated";
const config = window.PROMPTLY_SUPABASE_CONFIG || {};
const supabaseClient = window.supabase && config.url && config.anonKey &&
  !config.url.startsWith("YOUR_") && !config.anonKey.startsWith("YOUR_")
  ? window.supabase.createClient(config.url, config.anonKey)
  : null;
let activeUserId = null;
let cloudQueue = Promise.resolve();
let latestCloudWrite = 0;
let cloudWritePending = false;

const defaultCategories = [
  {
    id: "text",
    name: "Text",
    parameters: [
      { id: "model", name: "მოდელი", type: "text", options: [] },
      { id: "tone", name: "ტონი", type: "select", options: ["პროფესიული", "მეგობრული", "შემოქმედებითი"] }
    ]
  },
  {
    id: "video",
    name: "Video",
    parameters: [
      { id: "duration", name: "ხანგრძლივობა (წმ)", type: "number", options: [] },
      { id: "resolution", name: "გარჩევადობა", type: "select", options: ["720p", "1080p", "4K"] }
    ]
  },
  {
    id: "image",
    name: "Image",
    parameters: [
      { id: "aspect-ratio", name: "ასპექტის თანაფარდობა", type: "select", options: ["1:1", "4:5", "16:9"] },
      { id: "style", name: "სტილი", type: "text", options: [] }
    ]
  },
  {
    id: "audio",
    name: "Audio",
    parameters: [
      { id: "voice", name: "ხმა", type: "text", options: [] },
      { id: "genre", name: "ჟანრი", type: "select", options: ["პოპი", "ჯაზი", "კლასიკური"] }
    ]
  }
];

function createDefaultData() {
  return { version: 1, categories: structuredClone(defaultCategories), prompts: [] };
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validateData(data) {
  if (!isRecord(data) || data.version !== 1 || !Array.isArray(data.categories) || !Array.isArray(data.prompts)) {
    throw new Error("ფაილის ფორმატი არასწორია ან ვერსია მხარდაჭერილი არ არის.");
  }

  const categoryIds = new Set();
  const categoryNames = new Set();
  for (const category of data.categories) {
    if (!isRecord(category) || !isNonEmptyString(category.id) || !isNonEmptyString(category.name) || !Array.isArray(category.parameters)) {
      throw new Error("კატეგორიის მონაცემები არასწორია.");
    }
    if (categoryIds.has(category.id)) throw new Error("კატეგორიის იდენტიფიკატორები უნიკალური უნდა იყოს.");
    const categoryName = category.name.trim().toLocaleLowerCase();
    if (categoryNames.has(categoryName)) throw new Error("კატეგორიის სახელები უნიკალური უნდა იყოს.");
    categoryIds.add(category.id);
    categoryNames.add(categoryName);
    const localIds = new Set();
    const parameterNames = new Set();
    for (const parameter of category.parameters) {
      if (!isRecord(parameter) || !isNonEmptyString(parameter.id) || !isNonEmptyString(parameter.name) ||
          !["text", "number", "select"].includes(parameter.type) || !Array.isArray(parameter.options) ||
          !parameter.options.every(isNonEmptyString) ||
          (parameter.type === "select" && parameter.options.length === 0) ||
          (parameter.type !== "select" && parameter.options.length > 0)) {
        throw new Error("პარამეტრის მონაცემები არასწორია.");
      }
      if (localIds.has(parameter.id)) throw new Error("პარამეტრის იდენტიფიკატორები უნიკალური უნდა იყოს კატეგორიის ფარგლებში.");
      const parameterName = parameter.name.trim().toLocaleLowerCase();
      if (parameterNames.has(parameterName)) throw new Error("პარამეტრის სახელები უნიკალური უნდა იყოს კატეგორიის ფარგლებში.");
      if (new Set(parameter.options).size !== parameter.options.length) throw new Error("ჩამოსაშლელი სიის ვარიანტები უნიკალური უნდა იყოს.");
      localIds.add(parameter.id);
      parameterNames.add(parameterName);
    }
  }

  const promptIds = new Set();
  for (const prompt of data.prompts) {
    if (!isRecord(prompt) || !isNonEmptyString(prompt.id) || !isNonEmptyString(prompt.title) ||
        typeof prompt.text !== "string" || !prompt.text.trim() || !categoryIds.has(prompt.categoryId) ||
        !isRecord(prompt.parameterValues) || !Array.isArray(prompt.tags) ||
        !prompt.tags.every(isNonEmptyString) || typeof prompt.favorite !== "boolean" ||
        !isNonEmptyString(prompt.createdAt) || !Number.isFinite(Date.parse(prompt.createdAt)) ||
        !isNonEmptyString(prompt.updatedAt) || !Number.isFinite(Date.parse(prompt.updatedAt))) {
      throw new Error("პრომპტის მონაცემები არასწორია.");
    }
    if (promptIds.has(prompt.id)) throw new Error("პრომპტის იდენტიფიკატორები უნიკალური უნდა იყოს.");
    promptIds.add(prompt.id);
    const category = data.categories.find(item => item.id === prompt.categoryId);
    const parameters = new Map(category.parameters.map(parameter => [parameter.id, parameter]));
    if (Object.keys(prompt.parameterValues).some(key => !parameters.has(key)) ||
        Object.entries(prompt.parameterValues).some(([key, value]) => {
          if (typeof value !== "string") return true;
          const parameter = parameters.get(key);
          if (parameter.type === "select") return value !== "" && !parameter.options.includes(value);
          if (parameter.type === "number") return value !== "" && !Number.isFinite(Number(value));
          return false;
        })) {
      throw new Error("პრომპტის პარამეტრის მნიშვნელობები არასწორია.");
    }
  }
  return data;
}

function readData() {
  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    return { data: createDefaultData(), warning: `ბრაუზერის საცავის წაკითხვა ვერ მოხერხდა: ${error.message}`, hasStoredData: false };
  }
  if (raw === null) return { data: createDefaultData(), warning: "", hasStoredData: false };
  try {
    return { data: validateData(JSON.parse(raw)), warning: "", hasStoredData: true };
  } catch (error) {
    return { data: createDefaultData(), warning: `შენახული მონაცემები დაზიანებულია. ნაჩვენებია ცარიელი ბიბლიოთეკა; არსებული საცავი არ შეცვლილა. ${error.message}`, hasStoredData: false };
  }
}

function cacheKeyForUser(userId) {
  return `${STORAGE_KEY}:user:${userId}`;
}

function readUserCache(userId) {
  let raw;
  try {
    raw = localStorage.getItem(cacheKeyForUser(userId));
  } catch (error) {
    return { data: createDefaultData(), warning: `ბრაუზერის საცავის წაკითხვა ვერ მოხერხდა: ${error.message}`, hasStoredData: false };
  }
  if (raw === null) return { data: createDefaultData(), warning: "", hasStoredData: false };
  try {
    return { data: validateData(JSON.parse(raw)), warning: "", hasStoredData: true };
  } catch (error) {
    return { data: createDefaultData(), warning: `შენახული მონაცემები დაზიანებულია. ნაჩვენებია ცარიელი ბიბლიოთეკა; არსებული საცავი არ შეცვლილა. ${error.message}`, hasStoredData: false };
  }
}

function cacheData(data) {
  validateData(data);
  try {
    const key = activeUserId ? cacheKeyForUser(activeUserId) : STORAGE_KEY;
    localStorage.setItem(key, JSON.stringify(data));
  } catch (error) {
    const message = error && error.name === "QuotaExceededError"
      ? "ბრაუზერის საცავი სავსეა. გაათავისუფლე ადგილი ან გაიტანე მონაცემები."
      : `მონაცემების შენახვა ვერ მოხერხდა: ${error.message}`;
    throw new Error(message);
  }
}

function dispatchSyncError(error) {
  const offline = !navigator.onLine;
  const detail = offline
    ? "ინტერნეტი არ არის. ცვლილებები ამ მოწყობილობაზე შენარჩუნებულია და ღრუბელში არ აიტვირთა."
    : `ღრუბელში შენახვა ვერ მოხერხდა. ცვლილებები ამ მოწყობილობაზე შენარჩუნებულია. ${error.message || ""}`;
  window.dispatchEvent(new CustomEvent("promptly:sync-error", { detail: { message: detail } }));
}

function rowsFor(data) {
  return {
    categories: data.categories.map(category => ({ id: category.id, name: category.name })),
    parameters: data.categories.flatMap(category => category.parameters.map(parameter => ({
      id: parameter.id,
      category_id: category.id,
      name: parameter.name,
      type: parameter.type,
      options: parameter.options
    }))),
    prompts: data.prompts.map(prompt => ({
      id: prompt.id,
      title: prompt.title,
      text: prompt.text,
      category_id: prompt.categoryId,
      parameter_values: prompt.parameterValues,
      tags: prompt.tags,
      favorite: prompt.favorite,
      created_at: prompt.createdAt,
      updated_at: prompt.updatedAt
    }))
  };
}

async function uploadData(userId, data) {
  if (!supabaseClient) throw new Error("Supabase-ის კონფიგურაცია ჯერ არ არის შევსებული.");
  if (activeUserId !== userId) throw new Error("ანგარიში შეიცვალა; მონაცემები არ აიტვირთა.");
  validateData(data);
  const rows = rowsFor(data);
  const { error } = await supabaseClient.rpc("replace_promptly_library", {
    p_categories: rows.categories,
    p_parameters: rows.parameters,
    p_prompts: rows.prompts
  });
  if (error) throw error;
}

function queueCloudWrite(data) {
  const userId = activeUserId;
  const snapshot = JSON.parse(JSON.stringify(data));
  const writeId = ++latestCloudWrite;
  cloudWritePending = true;
  cloudQueue = cloudQueue.then(async () => {
    if (activeUserId !== userId) return;
    await uploadData(userId, snapshot);
    if (writeId === latestCloudWrite) cloudWritePending = false;
  }).catch(dispatchSyncError);
}

function syncCurrentData(data) {
  if (activeUserId && cloudWritePending) queueCloudWrite(data);
  return cloudQueue;
}

function writeData(data) {
  cacheData(data);
  if (activeUserId) queueCloudWrite(data);
  return true;
}

async function loadCloudData() {
  if (!supabaseClient) throw new Error("Supabase-ის კონფიგურაცია ჯერ არ არის შევსებული.");
  const [categoryResult, parameterResult, promptResult] = await Promise.all([
    supabaseClient.from("categories").select("id,name"),
    supabaseClient.from("parameters").select("id,category_id,name,type,options"),
    supabaseClient.from("prompts").select("id,title,text,category_id,parameter_values,tags,favorite,created_at,updated_at")
  ]);
  if (categoryResult.error) throw categoryResult.error;
  if (parameterResult.error) throw parameterResult.error;
  if (promptResult.error) throw promptResult.error;

  const categories = categoryResult.data.map(category => ({
    id: category.id,
    name: category.name,
    parameters: parameterResult.data
      .filter(parameter => parameter.category_id === category.id)
      .map(parameter => ({ id: parameter.id, name: parameter.name, type: parameter.type, options: parameter.options || [] }))
  }));
  const prompts = promptResult.data.map(prompt => ({
    id: prompt.id,
    title: prompt.title,
    text: prompt.text,
    categoryId: prompt.category_id,
    parameterValues: prompt.parameter_values || {},
    tags: prompt.tags || [],
    favorite: prompt.favorite,
    createdAt: prompt.created_at,
    updatedAt: prompt.updated_at
  }));
  const data = validateData({ version: 1, categories, prompts });
  return { data, isEmpty: !categoryResult.data.length && !parameterResult.data.length && !promptResult.data.length };
}

function setUserId(userId) {
  if (activeUserId !== userId) {
    latestCloudWrite += 1;
    cloudWritePending = false;
  }
  activeUserId = userId;
}

function hasCompletedLegacyMigration() {
  try {
    return localStorage.getItem(LEGACY_MIGRATION_KEY) === "true";
  } catch (error) {
    return false;
  }
}

function markLegacyMigrationComplete() {
  try {
    localStorage.setItem(LEGACY_MIGRATION_KEY, "true");
  } catch (error) {
    throw new Error(`მიგრაციის მდგომარეობის შენახვა ვერ მოხერხდა: ${error.message}`);
  }
}

function parseImport(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("ფაილი არ არის სწორი JSON.");
  }
  return validateData(parsed);
}

window.PromptlyStorage = {
  createDefaultData, readData, readUserCache, writeData, cacheData, parseImport,
  getSupabaseClient: () => supabaseClient, setUserId, loadCloudData, uploadData, syncCurrentData,
  hasCompletedLegacyMigration, markLegacyMigrationComplete
};
})();
