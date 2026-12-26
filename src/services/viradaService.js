// ============================================================================
// SERVIÇO DO MODO DE VIRADA POR MÁQUINA HAAS (1 HORA — TEMA LARANJA)
// [LÓGICA]: Cada máquina Haas (Haas 1, Haas 2, Haas 3) tem seu próprio
// cronômetro independente de Virada salvo em localStorage.
// ============================================================================

import { getActiveMachineId } from '../config/machines.js';

export const VIRADA_LIMIT_MS = 60 * 60 * 1000; // 1 hora exata (3600s)

function getKey(machineId = getActiveMachineId()) {
  return `perto_haas_virada_${machineId}_v1`;
}

export const viradaService = {
  getState(machineId = getActiveMachineId()) {
    try {
      const raw = localStorage.getItem(getKey(machineId));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed?.active || !parsed?.startedAt) return null;
      return parsed;
    } catch {
      return null;
    }
  },

  isActiveFor(machineId) {
    return Boolean(this.getState(machineId)?.active);
  },

  start({ substituteMatricula, substituteName = '', principalMatricula, principalName = '' }, machineId = getActiveMachineId()) {
    const payload = {
      active: true,
      machineId,
      substituteMatricula: String(substituteMatricula).trim(),
      substituteName: String(substituteName).trim(),
      principalMatricula: String(principalMatricula || '').trim(),
      principalName: String(principalName || '').trim(),
      startedAt: Date.now(),
      exceededAlertShown: false,
      exceededAcknowledged: false
    };
    localStorage.setItem(getKey(machineId), JSON.stringify(payload));
    return payload;
  },

  markExceededShown(acknowledged = false, machineId = getActiveMachineId()) {
    const current = this.getState(machineId);
    if (!current) return null;
    const next = {
      ...current,
      exceededAlertShown: true,
      exceededAcknowledged: acknowledged ? true : current.exceededAcknowledged
    };
    localStorage.setItem(getKey(machineId), JSON.stringify(next));
    return next;
  },

  stop(machineId = getActiveMachineId()) {
    const prev = this.getState(machineId);
    localStorage.removeItem(getKey(machineId));
    return prev;
  },

  getTimerMetrics(state = this.getState()) {
    if (!state?.active) return null;
    const elapsedMs = Math.max(0, Date.now() - Number(state.startedAt));
    const exceeded = elapsedMs >= VIRADA_LIMIT_MS;
    const diffMs = exceeded ? elapsedMs - VIRADA_LIMIT_MS : VIRADA_LIMIT_MS - elapsedMs;
    return {
      elapsedMs,
      exceeded,
      formattedRemainingOrOver: formatDuration(diffMs),
      formattedElapsed: formatDuration(elapsedMs)
    };
  }
};

export function formatDuration(ms) {
  const totalSec = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
