// Persistence failures live independently of transient action feedback. A
// successful write clears only its own failure, never another storage target's.
export function createSaveStatus(write, showProgress = () => {}) {
  const saved = { campaigns: true, preferences: true };
  let timer;
  let saving = false;
  function render() {
    const campaigns = !saved.campaigns;
    const preferences = !saved.preferences;
    write({
      campaigns,
      preferences,
      message: campaigns
        ? "Your latest campaign changes aren't saved. Download any campaigns you changed before closing this page."
        : preferences
          ? "Your latest palettes and default palette aren't saved. Download unsaved data before closing this page."
          : '',
    });
  }
  function clearProgress() {
    clearTimeout(timer);
    timer = undefined;
    if (saving) showProgress(false);
    saving = false;
  }
  render();
  return {
    // Measure the whole queue. A stream of edits must not restart the delay or
    // hide the indicator when only the first transaction finishes.
    pending(active) {
      if (!active) return clearProgress();
      timer ??= setTimeout(() => {
        saving = true;
        showProgress(true);
      }, 800);
    },
    update(target, success) {
      if (saved[target] === success) return;
      saved[target] = success;
      render();
    },
    dispose: clearProgress,
  };
}
