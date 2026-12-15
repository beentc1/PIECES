const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];

function selectTab(tab) {
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
  }
  if (tab.id === 'study-tab') {
    import('./study/gallery.js');
    import('./study/type-curves.js');
    import('./study/process.js');
    import('./study/motion.js');
  }
}

for (const tab of tabs) {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', event => {
    let next;
    switch (event.key) {
      case 'Home': next = tabs[0]; break;
      case 'End': next = tabs[1]; break;
      case 'ArrowLeft':
      case 'ArrowRight': next = tabs.find(item => item !== tab); break;
      default: return;
    }
    event.preventDefault();
    selectTab(next);
    next.focus();
  });
}
