const revision = new URL(import.meta.url).search;
const [{makePoint, makeRoute, validateWorkspace}, {isDomesticRoute}] = await Promise.all([
  import('./editor-model.js' + revision),
  import('./flight-range.js' + revision),
]);

const storageKey = 'arctic-network-planner-draft-v1';
const exportName = 'project-routes.json';
const hubPoints = ['Талаги', 'Васьково', 'Мурманск', 'Петрозаводск', 'Нарьян-Мар'];
const sortNames = new Intl.Collator('ru').compare;

export function createRouteEditor(root, referencePoints, publishedVersion) {
  const dialog = root.querySelector('[data-route-editor]');
  const routeForm = dialog.querySelector('[data-editor-route-form]');
  const pointForm = dialog.querySelector('[data-editor-point-form]');
  const from = routeForm.elements.namedItem('from');
  const to = routeForm.elements.namedItem('to');
  const deleteList = dialog.querySelector('[data-editor-delete-list]');
  const deleteButton = dialog.querySelector('[data-editor-delete]');
  const undoButton = dialog.querySelector('[data-editor-undo]');
  const loadInput = dialog.querySelector('[data-editor-import]');
  const confirmation = dialog.querySelector('[data-editor-confirm]');
  const status = dialog.querySelector('[data-editor-status]');
  const reset = dialog.querySelector('[data-editor-reset]');
  const official = validateWorkspace(publishedVersion, referencePoints);
  let draft = official;
  let previousDeletion;
  let pending;
  let loadError = '';
  let lastFocus;

  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) draft = validateWorkspace(JSON.parse(raw), referencePoints);
  } catch {
    loadError = 'Не удалось прочитать сохранённый черновик. Открыта опубликованная версия.';
  }

  const editor = {
    get workspace() { return draft; },
    get published() { return official; },
    get hasDraft() { return !sameAsPublished(); },
    onApplied: null,
    open(routeId) {
      lastFocus = document.activeElement;
      render(routeId);
      writeStatus(loadError || (sameAsPublished() ? 'Открыта опубликованная версия.' : 'Открыт локальный черновик.'));
      loadError = '';
      dialog.showModal();
    }
  };

  function sameAsPublished() {
    return JSON.stringify(draft) === JSON.stringify(official);
  }

  function writeStatus(message, invalid = false) {
    status.textContent = message;
    status.classList.toggle('text-destructive', invalid);
  }

  function addOptions(select, preferred, groups) {
    const current = preferred || select.value;
    select.replaceChildren(new Option('Выберите пункт', ''));
    for (const [label, names] of groups) {
      const group = document.createElement('optgroup');
      group.label = label;
      for (const name of names) group.append(new Option(name, name));
      select.append(group);
    }
    if (Array.from(select.options).some(option => option.value === current)) select.value = current;
  }

  function domesticWorkspace() {
    const points = {...referencePoints, ...draft.customPoints};
    const routes = draft.routes.filter(route => isDomesticRoute(route, points));
    const customPoints = Object.fromEntries(Object.entries(draft.customPoints).filter(([, point]) => !point.foreign));
    return {...draft, routes, customPoints};
  }

  function render(selectedRoute) {
    const {routes: domesticRoutes, customPoints} = domesticWorkspace();
    const points = {...referencePoints, ...customPoints};
    const allPoints = new Set(Object.keys(points).filter(name => !points[name].foreign));
    const hubs = hubPoints.filter(name => allPoints.delete(name));
    const groups = [['Западное плечо', hubs], ['Другие пункты', [...allPoints].sort(sortNames)]];
    addOptions(from, '', groups);
    addOptions(to, '', groups);

    const previousSelection = selectedRoute || deleteList.value;
    deleteList.replaceChildren();
    for (const route of domesticRoutes) deleteList.add(new Option(route.names.join(' → '), route.id));
    if (domesticRoutes.some(route => route.id === previousSelection)) deleteList.value = previousSelection;
    if (!domesticRoutes.length) deleteList.add(new Option('В проекте пока нет маршрутов по России', ''));
    deleteList.disabled = !domesticRoutes.length;
    deleteButton.disabled = !domesticRoutes.length;
    undoButton.hidden = !previousDeletion;
    reset.disabled = sameAsPublished();
  }

  function commit(candidate, message, routeId = '') {
    draft = validateWorkspace(candidate, referencePoints);
    let persisted = true;
    try {
      if (sameAsPublished()) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(draft));
    } catch { persisted = false; }
    render(routeId);
    editor.onApplied?.(draft, routeId);
    writeStatus(persisted ? message : message + ' Браузер заблокировал сохранение. Скачайте JSON, чтобы сохранить правки.');
  }

  function notifyError(error) {
    writeStatus(error instanceof Error ? error.message : 'Операцию выполнить не удалось.', true);
  }

  function clearConfirmation() {
    pending = null;
    confirmation.hidden = true;
  }

  function confirm(candidate, prompt, message) {
    pending = {candidate, message};
    confirmation.querySelector('[data-editor-confirm-text]').textContent = prompt;
    confirmation.hidden = false;
    confirmation.querySelector('[data-editor-apply]').focus();
  }

  dialog.querySelector('[data-editor-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    clearConfirmation();
    lastFocus?.focus();
  });

  routeForm.addEventListener('submit', event => {
    event.preventDefault();
    try {
      clearConfirmation();
      const fields = Object.fromEntries(new FormData(routeForm));
      const added = makeRoute(fields, draft);
      commit({...draft, routes: [...draft.routes, added]}, 'Маршрут добавлен. Его можно увидеть на карте после закрытия редактора.', added.id);
      to.value = '';
      routeForm.elements.namedItem('when').value = '';
      routeForm.elements.namedItem('detail').value = '';
    } catch (error) { notifyError(error); }
  });

  pointForm.addEventListener('submit', event => {
    event.preventDefault();
    try {
      clearConfirmation();
      const fields = Object.fromEntries(new FormData(pointForm));
      commit(makePoint(fields, draft, referencePoints), 'Пункт добавлен. Его можно выбрать в полях маршрута.');
      to.value = fields.name.trim();
      pointForm.reset();
      pointForm.closest('details').open = false;
      to.focus();
    } catch (error) { notifyError(error); }
  });

  deleteButton.addEventListener('click', () => {
    const index = draft.routes.findIndex(route => route.id === deleteList.value);
    if (index < 0) return;
    try {
      clearConfirmation();
      previousDeletion = {index, route: draft.routes[index]};
      commit({...draft, routes: draft.routes.filter((_, position) => position !== index)}, 'Маршрут удалён из локального проекта.');
    } catch (error) { notifyError(error); }
  });

  undoButton.addEventListener('click', () => {
    if (!previousDeletion) return;
    try {
      clearConfirmation();
      const {route, index} = previousDeletion;
      const routes = [...draft.routes];
      routes.splice(index, 0, route);
      const restored = validateWorkspace({...draft, routes}, referencePoints);
      previousDeletion = null;
      commit(restored, 'Удалённый маршрут восстановлен.', route.id);
    } catch (error) { notifyError(error); }
  });

  dialog.querySelector('[data-editor-export]').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(domesticWorkspace(), null, 2) + '\n'], {type: 'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = exportName;
    dialog.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  loadInput.addEventListener('change', async () => {
    const file = loadInput.files[0];
    loadInput.value = '';
    if (!file) return;
    try {
      clearConfirmation();
      if (file.size > 2_000_000) throw new Error('Файл больше 2 МБ.');
      const imported = validateWorkspace(JSON.parse(await file.text()), referencePoints);
      confirm(imported, 'Заменить текущий черновик данными из файла?', 'Версия из файла открыта.');
    } catch (error) {
      notifyError(error instanceof SyntaxError ? new Error('Файл не содержит корректный JSON.') : error);
    }
  });

  reset.addEventListener('click', () => {
    confirm(official, 'Сбросить локальные изменения и открыть опубликованную версию?', 'Открыта опубликованная версия.');
  });

  confirmation.querySelector('[data-editor-cancel]').addEventListener('click', () => {
    clearConfirmation();
    loadInput.focus();
  });
  confirmation.querySelector('[data-editor-apply]').addEventListener('click', () => {
    if (!pending) return;
    try {
      const {candidate, message} = pending;
      clearConfirmation();
      previousDeletion = null;
      commit(candidate, message);
    } catch (error) { notifyError(error); }
  });
  return editor;
}
