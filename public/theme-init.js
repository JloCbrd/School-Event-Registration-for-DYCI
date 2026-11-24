// Applies the saved theme before Angular starts, so the page does not flash the wrong colors.
(function () {
  var theme = null;
  try {
    theme = localStorage.getItem('campuspass-theme');
  } catch (e) {
    /* storage unavailable */
  }
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', theme);
})();
