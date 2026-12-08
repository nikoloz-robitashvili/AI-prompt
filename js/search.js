(function () {
function filterAndSortPrompts(prompts, categories, options) {
  const query = options.query.trim().toLocaleLowerCase();
  const categoryMap = new Map(categories.map(category => [category.id, category]));
  const filtered = prompts.filter(prompt => {
    if (options.categoryId && prompt.categoryId !== options.categoryId) return false;
    if (options.favoritesOnly && !prompt.favorite) return false;
    if (!query) return true;
    const category = categoryMap.get(prompt.categoryId);
    const parameterNames = new Map((category?.parameters || []).map(parameter => [parameter.id, parameter.name]));
    const values = [
      prompt.title,
      prompt.text,
      ...prompt.tags,
      ...Object.entries(prompt.parameterValues).flatMap(([id, value]) => [parameterNames.get(id) || "", value])
    ];
    return values.some(value => String(value).toLocaleLowerCase().includes(query));
  });

  const sorters = {
    "updated-desc": (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
    "created-desc": (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    "title-asc": (a, b) => a.title.localeCompare(b.title, "ka", { sensitivity: "base" }),
    "title-desc": (a, b) => b.title.localeCompare(a.title, "ka", { sensitivity: "base" })
  };
  return filtered.sort(sorters[options.sort] || sorters["updated-desc"]);
}

window.PromptlySearch = { filterAndSortPrompts };
})();
