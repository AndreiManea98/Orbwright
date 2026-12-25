// The notice at the top of the window when a newer version exists.
export function watchUpdates(bar) {
  if (!window.updates) return;
  let later = '';
  const show = state => {
    if (state.step === 'none' || (state.step === 'ready' && later === state.version)) { bar.hidden = true; return; }
    const words = {
      ready: `Version ${state.version} is available.`,
      loading: `Downloading version ${state.version}: ${state.percent || 0}%`,
      installing: `Installing version ${state.version}. The app will restart.`,
      failed: 'The update could not be downloaded. Check your connection and try again.',
    };
    const text = document.createElement('span');
    text.textContent = words[state.step];
    bar.replaceChildren(text);
    if (state.step === 'ready' || state.step === 'failed') {
      const now = document.createElement('button');
      now.textContent = state.step === 'ready' ? 'Update now' : 'Try again';
      now.addEventListener('click', () => window.updates.install());
      const wait = document.createElement('button');
      wait.textContent = 'Later';
      wait.className = 'quiet';
      wait.addEventListener('click', () => { later = state.version; bar.hidden = true; });
      bar.append(now, wait);
    }
    bar.hidden = false;
  };
  window.updates.onChange(show);
  window.updates.state().then(show);
}
