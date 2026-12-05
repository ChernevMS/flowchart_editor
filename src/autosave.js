function load() {
  try {
    const raw = macHost ? macHost.initialProject : localStorage.getItem(STORE);
    if (raw) return normalizedProject(JSON.parse(raw));
  }
  catch {}
  return newProject(example('main'));
}
function saveLocal() {
  const data=JSON.stringify(project);
  if (macHost) macHost.send('autosave',data);
  else {
    try {localStorage.setItem(STORE,data);}
    catch {notice='Автосохранение недоступно. Сохрани проект в файл.';}
  }
  refreshThumbnail();
}
