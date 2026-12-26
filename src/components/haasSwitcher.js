// ============================================================================
// BARRA SELETORA DAS MÁQUINAS HAAS 1, HAAS 2 E HAAS 3 (20 TORRES CADA)
// [LÓGICA]: Permite alternar instantaneamente entre Haas 1, Haas 2 e Haas 3,
// destacando a máquina ativa e indicando visualmente se alguma está em Virada.
// ============================================================================

import { HAAS_MACHINES } from '../config/machines.js';
import { viradaService } from '../services/viradaService.js';
import { escapeHtml } from '../utils/helpers.js';

export function renderHaasSwitcher(container, state, handlers) {
  if (!container) return;
  container.innerHTML = HAAS_MACHINES.map((m) => {
    const active = state.machineId === m.id;
    const inVirada = viradaService.isActiveFor(m.id);
    return `
      <button
        type="button"
        class="haas-switcher__btn ${active ? 'haas-switcher__btn--active' : ''}"
        data-select-haas="${escapeHtml(m.id)}"
        aria-pressed="${active ? 'true' : 'false'}"
      >
        <span>${escapeHtml(m.name)}</span>
        ${inVirada ? '<span class="haas-switcher__dot" title="Em Modo Virada"></span>' : ''}
      </button>
    `;
  }).join('');

  container.querySelectorAll('[data-select-haas]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextId = btn.dataset.selectHaas;
      if (nextId && nextId !== state.machineId) {
        handlers.onSwitchHaasMachine(nextId);
      }
    });
  });
}
