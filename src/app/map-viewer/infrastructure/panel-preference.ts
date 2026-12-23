const PANEL_HIDDEN_KEY = 'geoportal.panel-hidden';

/** Did the user hide the side panel in a previous visit? */
export function panelHiddenByUser(): boolean {
  try {
    return localStorage.getItem(PANEL_HIDDEN_KEY) === '1';
  } catch {
    return false; // storage blocked by the browser: the panel is simply shown
  }
}

export function rememberPanelHidden(hidden: boolean): void {
  try {
    if (hidden) {
      localStorage.setItem(PANEL_HIDDEN_KEY, '1');
    } else {
      localStorage.removeItem(PANEL_HIDDEN_KEY);
    }
  } catch {
    // storage blocked: the choice lasts only this visit
  }
}
