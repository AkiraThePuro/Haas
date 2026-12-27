// ============================================================================
// SERVIÇO DE SINCRONIZAÇÃO 24 HORAS COM O M&M — HAAS 1, 2 E 3 (PERTO S.A.)
// [LÓGICA]: Protegido contra race conditions na troca Haas 1/2/3 via switchEpoch
// + AbortController, cache de perfis isolado por máquina, ACK idempotente M30,
// fila de 1200 IDs de auditoria e filtro SSE por máquina ativa.
// ============================================================================

import { getActiveMachineId } from '../config/machines.js';

const URL_KEY = 'perto_haas_mm_url_v1';

function getProfilesCacheKey(machineId) {
  return `perto_haas_mm_profiles_${machineId}_v1`;
}

function getSyncedIdsKey(machineId) {
  return `perto_haas_synced_audit_${machineId}_v1`;
}

function getProcessedCmdsKey(machineId) {
  return `perto_haas_processed_cmds_${machineId}_v1`;
}

const DEFAULT_CNC_LIVE = {
  cncConnected: false,
  cncStatus: 'DESCONECTADA',
  activeProgram: '—',
  activeTool: '—',
  cncPartCount: 0
};

let heartbeatTimer = null;
let sseReconnectTimer = null;
let eventSource = null;
let payloadProvider = null;
let onRemoteCommand = null;
let onUnreadMessages = null;
let onHaasRecipesUpdate = null;
let listeners = [];
let inFlight = false;
let pendingResync = false;
let activeAbortController = null;
let switchEpoch = 0;
let switchingMachine = false;
const pendingAckByMachine = {};

const status = {
  configured: false,
  connected: false,
  serverUrl: '',
  lastSyncAt: null,
  lastError: '',
  profilesVersion: 0,
  profilesSignature: '',
  cncLive: { ...DEFAULT_CNC_LIVE }
};

function decodeMmCode(raw) {
  const clean = String(raw || '').trim().toUpperCase();
  const m = clean.match(/^(?:MM-)?([0-9A-Z]{4})-?([0-9A-Z]{3})(?::(\d{1,5}))?$/);
  if (!m) return '';
  const num = parseInt(m[1] + m[2], 36);
  if (!Number.isFinite(num) || num < 0 || num > 0xffffffff) return '';
  const ip = [(num >>> 24) & 255, (num >>> 16) & 255, (num >>> 8) & 255, num & 255].join('.');
  const port = m[3] || '3840';
  return `http://${ip}:${port}`;
}

function normalizeServerUrl(raw) {
  const decoded = decodeMmCode(raw);
  if (decoded) return decoded;
  let s = String(raw || '').trim().replace(/\/+$/, '');
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = `http://${s}`;
  try {
    const u = new URL(s);
    if (!u.port) u.port = '3840';
    return u.origin;
  } catch {
    return s;
  }
}

function loadIdList(key) {
  try {
    const arr = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function appendIdList(key, ids, limit) {
  if (!ids.length) return;
  try {
    const prev = loadIdList(key);
    const merged = Array.from(new Set([...prev, ...ids])).slice(-limit);
    localStorage.setItem(key, JSON.stringify(merged));
  } catch {
    // Ignora quota
  }
}

function emit() {
  const snap = { ...status, cncLive: { ...status.cncLive } };
  listeners.forEach((fn) => {
    try {
      fn(snap);
    } catch {
      // Ignora
    }
  });
}

function saveCachedProfiles(machineId, profiles) {
  if (!Array.isArray(profiles)) return;
  try {
    localStorage.setItem(getProfilesCacheKey(machineId), JSON.stringify(profiles));
  } catch {
    // Ignora
  }
}

function saveAllHaasProfileCaches(allProfiles) {
  if (!Array.isArray(allProfiles)) return;
  ['haas-1', 'haas-2', 'haas-3'].forEach((mid) => {
    const filtered = allProfiles.filter((p) => p.isMaster || (p.machines || []).includes(mid));
    saveCachedProfiles(mid, filtered);
  });
}

function scheduleSseReconnect() {
  if (sseReconnectTimer || !status.serverUrl) return;
  sseReconnectTimer = setTimeout(() => {
    sseReconnectTimer = null;
    connectSse();
  }, 6000);
}

function connectSse() {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
  if (!status.serverUrl || typeof EventSource === 'undefined') return;
  try {
    eventSource = new EventSource(`${status.serverUrl}/api/events`);
    eventSource.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data || '{}');
        if (msg.type === 'profiles-updated' || msg.type === 'haas-recipes-updated') {
          mmSyncService.syncNow();
        } else if (msg.type === 'cnc-telemetry' && msg.machineId === getActiveMachineId()) {
          mmSyncService.syncNow();
        } else if (
          msg.type === 'leader-message' &&
          (!Array.isArray(msg.targetMachines) || msg.targetMachines.includes(getActiveMachineId()))
        ) {
          mmSyncService.syncNow();
        }
      } catch {
        // Ignora
      }
    };
    eventSource.onerror = () => {
      if (eventSource && eventSource.readyState === EventSource.CLOSED) {
        eventSource.close();
        eventSource = null;
        scheduleSseReconnect();
      }
    };
  } catch {
    scheduleSseReconnect();
  }
}

export const mmSyncService = {
  // [CUIDADO]: Trava e aborta qualquer sync em voo durante troca Haas 1 <-> 2 <-> 3
  beginMachineSwitch() {
    switchingMachine = true;
    switchEpoch += 1;
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    status.cncLive = { ...DEFAULT_CNC_LIVE };
    emit();
  },

  endMachineSwitch() {
    switchingMachine = false;
    switchEpoch += 1;
    if (this.getServerUrl()) {
      this.syncNow();
    }
  },

  getServerUrl() {
    try {
      return normalizeServerUrl(localStorage.getItem(URL_KEY) || '');
    } catch {
      return '';
    }
  },

  setServerUrl(rawUrl) {
    const url = normalizeServerUrl(rawUrl);
    try {
      if (url) localStorage.setItem(URL_KEY, url);
      else localStorage.removeItem(URL_KEY);
    } catch {
      // Ignora
    }
    status.serverUrl = url;
    status.configured = Boolean(url);
    status.connected = false;
    status.lastError = '';
    if (url) {
      connectSse();
      this.syncNow();
    } else if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    emit();
    return url;
  },

  getCachedProfiles(machineId = getActiveMachineId()) {
    try {
      const parsed = JSON.parse(localStorage.getItem(getProfilesCacheKey(machineId)) || 'null');
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
    } catch {
      return null;
    }
  },

  getStatus() {
    return { ...status, cncLive: { ...status.cncLive } };
  },

  subscribe(fn) {
    listeners.push(fn);
    return () => {
      listeners = listeners.filter((item) => item !== fn);
    };
  },

  async testConnection(rawUrl) {
    const url = normalizeServerUrl(rawUrl || this.getServerUrl());
    if (!url) return { ok: false, error: 'Informe o endereço do M&M (ex: http://192.168.0.107:3840).' };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch(`${url}/api/health`, { signal: controller.signal });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || `Servidor respondeu HTTP ${res.status}` };
      }
      return { ok: true, url, data };
    } catch (err) {
      return {
        ok: false,
        error: err.name === 'AbortError' ? 'Tempo esgotado. Verifique o Wi-Fi e o IP do PC M&M.' : err.message
      };
    } finally {
      clearTimeout(timer);
    }
  },

  async autoDiscover() {
    const candidates = [];
    try {
      const host = window.location.hostname;
      if (host && host !== 'localhost' && host !== '127.0.0.1') {
        candidates.push(`http://${host}:3840`);
      }
    } catch {
      // Ignora
    }
    candidates.push('http://localhost:3840', 'http://127.0.0.1:3840');

    for (const candidate of Array.from(new Set(candidates))) {
      const res = await this.testConnection(candidate);
      if (res.ok && res.data?.app === 'MetalMaker-MM') {
        this.setServerUrl(res.url);
        await this.syncNow();
        return { ok: true, url: res.url };
      }
    }

    // Varredura universal em qualquer rede Wi-Fi/Ethernet da fábrica
    const prefixes = ['192.168.0', '192.168.1', '192.168.15', '10.0.0', '10.0.1'];
    const probeFast = async (url) => {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), 420);
      try {
        const r = await fetch(`${url}/api/health`, { signal: c.signal });
        clearTimeout(t);
        const j = await r.json().catch(() => ({}));
        return j?.ok && j?.app === 'MetalMaker-MM' ? url : null;
      } catch {
        clearTimeout(t);
        return null;
      }
    };

    for (const prefix of prefixes) {
      const ips = [];
      for (let i = 1; i <= 254; i += 1) ips.push(`http://${prefix}.${i}:3840`);
      for (let i = 0; i < ips.length; i += 32) {
        const hit = (await Promise.all(ips.slice(i, i + 32).map(probeFast))).find(Boolean);
        if (hit) {
          this.setServerUrl(hit);
          await this.syncNow();
          return { ok: true, url: hit };
        }
      }
    }
    return { ok: false, error: 'M&M não encontrado automaticamente. Informe o IP do PC do Líder.' };
  },

  async syncNow() {
    const url = this.getServerUrl();
    status.serverUrl = url;
    status.configured = Boolean(url);
    if (!url || !payloadProvider || switchingMachine) {
      emit();
      return false;
    }

    if (inFlight) {
      pendingResync = true;
      return false;
    }

    const rawPayload = payloadProvider();
    if (!rawPayload) return false;
    const machineId = rawPayload.machineId || getActiveMachineId();
    const myEpoch = switchEpoch;

    inFlight = true;
    const syncedSet = new Set(loadIdList(getSyncedIdsKey(machineId)));
    const pendingAudit = (rawPayload.auditLog || [])
      .filter((ev) => ev?.id && !syncedSet.has(ev.id))
      .slice(0, 60);
    const ackBatch = [...(pendingAckByMachine[machineId] || [])];

    const controller = new AbortController();
    activeAbortController = controller;
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      const res = await fetch(`${url}/api/tablet/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          machineId,
          operator: rawPayload.operator || null,
          virada: rawPayload.virada || null,
          occupiedTurrets: rawPayload.occupiedTurrets || 0,
          totalTurrets: rawPayload.totalTurrets || 0,
          expiredCount: rawPayload.expiredCount || 0,
          alertCount: rawPayload.alertCount || 0,
          turretsSnapshot: rawPayload.turretsSnapshot || [],
          activeExit: rawPayload.activeExit || null,
          recentExits: rawPayload.recentExits || [],
          messageReceipts: rawPayload.messageReceipts || [],
          auditEvents: pendingAudit,
          ackCommandIds: ackBatch
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      if (ackBatch.length > 0 && pendingAckByMachine[machineId]) {
        const sentSet = new Set(ackBatch);
        pendingAckByMachine[machineId] = pendingAckByMachine[machineId].filter((id) => !sentSet.has(id));
      }
      if (pendingAudit.length > 0) {
        appendIdList(getSyncedIdsKey(machineId), pendingAudit.map((e) => e.id), 1200);
      }
      if (Array.isArray(data.allProfiles)) {
        saveAllHaasProfileCaches(data.allProfiles);
      } else if (Array.isArray(data.profiles)) {
        saveCachedProfiles(machineId, data.profiles);
      }
      if (Array.isArray(data.profiles)) {
        status.profilesSignature = data.profiles.map((p) => `${p.id}:${p.pinHash || ''}`).join('|');
      }

      // [CUIDADO]: Se operador trocou de máquina Haas durante o fetch, descarta atualização visual/M30!
      if (myEpoch !== switchEpoch || machineId !== getActiveMachineId() || switchingMachine) {
        return false;
      }

      if (Array.isArray(rawPayload.messageReceipts) && rawPayload.messageReceipts.length > 0 && rawPayload.onReceiptsSent) {
        rawPayload.onReceiptsSent(rawPayload.messageReceipts.map((r) => r.messageId));
      }

      status.connected = true;
      status.lastSyncAt = new Date().toISOString();
      status.lastError = '';
      status.profilesVersion = Number(data.profilesVersion || 0);
      if (data.cncLive) {
        status.cncLive = { ...status.cncLive, ...data.cncLive };
      }
      emit();

      // [LÓGICA]: Sincroniza receitas Haas enviadas pelo M&M PC
      if (Array.isArray(data.haasRecipes) && onHaasRecipesUpdate) {
        try {
          await onHaasRecipesUpdate(data.haasRecipes, machineId);
        } catch {
          // Ignora
        }
      }

      // [LÓGICA]: Entrega garantida de Recados/Advertências como Pop-up automático (para Haas 1, 2 e 3!)
      if (Array.isArray(data.unreadMessages) && data.unreadMessages.length > 0 && onUnreadMessages) {
        try {
          await onUnreadMessages(data.unreadMessages);
        } catch {
          // Ignora
        }
      }

      if (Array.isArray(data.commands) && data.commands.length > 0 && onRemoteCommand) {
        const procKey = getProcessedCmdsKey(machineId);
        const processedSet = new Set(loadIdList(procKey));
        const newlyDone = [];
        for (const cmd of data.commands) {
          if (myEpoch !== switchEpoch || machineId !== getActiveMachineId()) break;
          if (!cmd?.id) continue;
          if (processedSet.has(cmd.id)) {
            newlyDone.push(cmd.id);
            continue;
          }
          try {
            await onRemoteCommand(cmd);
            newlyDone.push(cmd.id);
          } catch {
            // Re-tenta no próximo ciclo
          }
        }
        if (newlyDone.length > 0) {
          appendIdList(procKey, newlyDone, 500);
          pendingAckByMachine[machineId] = Array.from(
            new Set([...(pendingAckByMachine[machineId] || []), ...newlyDone])
          );
          pendingResync = true;
        }
      }
      return true;
    } catch (err) {
      if (myEpoch === switchEpoch && !switchingMachine) {
        status.connected = false;
        status.lastError = err.name === 'AbortError' ? 'Sem resposta do PC M&M' : err.message;
        emit();
      }
      return false;
    } finally {
      clearTimeout(timer);
      if (activeAbortController === controller) activeAbortController = null;
      inFlight = false;
      if (pendingResync && !switchingMachine) {
        pendingResync = false;
        setTimeout(() => this.syncNow(), 400);
      }
    }
  },

  start({ getPayload, onCommand, onUnread, onHaasRecipes }) {
    payloadProvider = getPayload;
    onRemoteCommand = onCommand;
    onUnreadMessages = onUnread || null;
    onHaasRecipesUpdate = onHaasRecipes || null;

    // [LÓGICA]: Permite pareamento direto via link ?mm=http://192.168.x.x:3840
    try {
      const paramUrl = new URLSearchParams(window.location.search).get('mm');
      if (paramUrl) this.setServerUrl(paramUrl);
    } catch {
      // Ignora
    }

    status.serverUrl = this.getServerUrl();
    status.configured = Boolean(status.serverUrl);

    if (status.configured) {
      connectSse();
      this.syncNow();
    } else {
      // [LÓGICA]: Descobre automaticamente o M&M na rede local / mesmo host!
      this.autoDiscover().catch(() => {});
    }

    if (!heartbeatTimer) {
      heartbeatTimer = setInterval(() => {
        if (this.getServerUrl() && !switchingMachine) this.syncNow();
      }, 4000);
    }

    window.addEventListener('online', () => {
      if (this.getServerUrl() && !switchingMachine) {
        connectSse();
        this.syncNow();
      }
    });
    window.addEventListener('pagehide', () => this.stop());
    emit();
  },

  stop() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (sseReconnectTimer) {
      clearTimeout(sseReconnectTimer);
      sseReconnectTimer = null;
    }
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
  }
};
