// @ts-check

/**
 * Own the entry placeholder while existing map/details stay mounted but concealed.
 * Layout boxes remain intact so panel restoration and canvas sizing agree.
 * @param {HTMLElement} workspace
 */
export function createCampaignLoadingShell(workspace) {
  const title = workspace.querySelector('.hp-title');
  const loading = workspace.querySelector('#hp-loading');
  if (!(title instanceof HTMLElement) || !(loading instanceof HTMLElement))
    throw new Error('Campaign loading shell is missing.');
  const recovery = document.getElementById('entry-recovery');
  if (!recovery) throw new Error('Campaign recovery link is missing.');
  const placeholder = [...loading.childNodes].map((node) => node.cloneNode(true));

  /** @type {ReturnType<typeof setTimeout>} */
  let captionTimer;
  /** @type {ReturnType<typeof setTimeout>} */
  let recoveryTimer;

  const clear = () => {
    clearTimeout(captionTimer);
    clearTimeout(recoveryTimer);
    recovery.hidden = true;
    delete loading.dataset.awaitingTerrain;
    loading.querySelector('.preparing-map')?.remove();
    loading.removeEventListener('terrainready', clear);
  };

  return {
    clear,
    /** @param {string} name */
    show(name) {
      workspace.dataset.loading = 'true';
      workspace.setAttribute('aria-busy', 'true');
      title.textContent = name;
      document.title = `${name} · Wilderness Almanac`;
      if (loading.hasAttribute('data-awaiting-terrain')) return;
      loading.replaceChildren(...placeholder.map((node) => node.cloneNode(true)));
      loading.hidden = false;
      loading.dataset.awaitingTerrain = '';
      loading.addEventListener('terrainready', clear);
      captionTimer = setTimeout(() => {
        const label = loading.querySelector('.sr-only');
        if (label) {
          label.className = 'preparing-map';
          label.textContent = 'Preparing map…';
        }
      }, 800);
      // The workspace is inert during imports. Keep a working native route
      // outside it even when the storage or module promise never settles.
      recoveryTimer = setTimeout(() => {
        recovery.hidden = false;
      }, 8000);
    },
    /** Release the shell once setMap has scheduled work, not when geometry finishes. */
    finish() {
      delete workspace.dataset.loading;
      workspace.removeAttribute('aria-busy');
      if (workspace.hidden || !workspace.querySelector('canvas[aria-busy="true"]')) {
        clear();
        loading.hidden = true;
      }
    },
  };
}
