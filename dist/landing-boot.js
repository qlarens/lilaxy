// Keep a mobile reload at the top while preserving anchors and history navigation.
if (!location.hash && matchMedia('(max-width: 760px)').matches &&
    performance.getEntriesByType('navigation')[0]?.type === 'reload') {
  const restoration = history.scrollRestoration;
  history.scrollRestoration = 'manual';
  addEventListener('pageshow', () => requestAnimationFrame(() => {
    scrollTo(0, 0);
    history.scrollRestoration = restoration;
  }), {once:true});
}

const theme = document.cookie.match(/(?:^|;\s*)lilaxy_theme=!?(light|dark)(?:;|$)/)?.[1];
document.documentElement.dataset.theme=theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
