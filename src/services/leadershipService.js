// ============================================================================
// SERVIÇO DE PERFIS NETFLIX, AUTENTICAÇÃO SHA-256 OFFLINE E RBAC — HAAS 1/2/3
// [LÓGICA]: Carrega perfis isolados por máquina Haas (Haas 1, 2 ou 3), valida
// PIN por SHA-256 salted e aplica fail-closed se machines estiver ausente.
// ============================================================================

import { DEFAULT_PROFILES } from '../config/leadership.js';
import { getActiveMachineId } from '../config/machines.js';
import { sha256Hex } from '../utils/sha256.js';
import { mmSyncService } from './mmSyncService.js';

const SESSION_KEY = 'perto_haas_leader_session_v2';

function normalizeProfile(p) {
  const name = String(p.name || p.username || 'Perfil').trim();
  const isMaster = Boolean(p.isMaster);
  const perms = p.permissions || {};
  return {
    id: String(p.id || name.toLowerCase()),
    name,
    username: String(p.username || name),
    displayName: String(p.displayName || name),
    role: String(p.role || 'Equipe Técnica'),
    unit: String(p.unit || 'Perto S.A. • Gravataí / RS'),
    pin: p.pin ? String(p.pin) : '',
    pinSalt: p.pinSalt ? String(p.pinSalt) : '',
    pinHash: p.pinHash ? String(p.pinHash) : '',
    initials: String(p.initials || name.slice(0, 2)).toUpperCase().slice(0, 3),
    color: String(p.color || p.accent || '#005ca9'),
    isMaster,
    machines: isMaster ? ['haas-1', 'haas-2', 'haas-3'] : Array.isArray(p.machines) ? p.machines : [],
    permissions: isMaster
      ? {
          managePresets: true,
          manageWear: true,
          manageTurrets: true,
          manageTags: true,
          viewAudit: true,
          manageBackup: true,
          manageProfiles: true
        }
      : {
          managePresets: Boolean(perms.managePresets),
          manageWear: Boolean(perms.manageWear),
          manageTurrets: Boolean(perms.manageTurrets),
          manageTags: Boolean(perms.manageTags),
          viewAudit: Boolean(perms.viewAudit),
          manageBackup: Boolean(perms.manageBackup),
          manageProfiles: false
        }
  };
}

function verifyProfilePin(prof, cleanPin) {
  if (!cleanPin) return false;
  if (prof.pinHash && prof.pinSalt) {
    return sha256Hex(`${prof.pinSalt}:${cleanPin}`) === prof.pinHash;
  }
  return Boolean(prof.pin && prof.pin === cleanPin);
}

function getAllProfilesForMachine(machineId = getActiveMachineId()) {
  const cached = mmSyncService.getCachedProfiles(machineId);
  const source = Array.isArray(cached) && cached.length > 0 ? cached : DEFAULT_PROFILES;
  return source
    .map(normalizeProfile)
    .filter((prof) => prof.isMaster || prof.machines.includes(machineId));
}

function toSafeSession(prof, loggedInAt) {
  return {
    id: prof.id,
    name: prof.name,
    username: prof.username,
    displayName: prof.displayName,
    role: prof.role,
    unit: prof.unit,
    initials: prof.initials,
    color: prof.color,
    isMaster: prof.isMaster,
    machines: prof.machines,
    permissions: prof.permissions,
    loggedInAt: loggedInAt || new Date().toISOString()
  };
}

export const leadershipService = {
  getAvailableProfiles(machineId = getActiveMachineId()) {
    return getAllProfilesForMachine(machineId).map((prof) => toSafeSession(prof));
  },

  getSession(machineId = getActiveMachineId()) {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const valid = getAllProfilesForMachine(machineId).find((acc) => acc.id === parsed?.id);
      if (!valid) return null;
      return toSafeSession(valid, parsed.loggedInAt);
    } catch {
      return null;
    }
  },

  isLeader(machineId = getActiveMachineId()) {
    return Boolean(this.getSession(machineId));
  },

  hasPermission(permissionKey, machineId = getActiveMachineId()) {
    const session = this.getSession(machineId);
    if (!session) return false;
    if (session.isMaster) return true;
    return Boolean(session.permissions?.[permissionKey]);
  },

  getActorName(machineId = getActiveMachineId()) {
    const session = this.getSession(machineId);
    return session ? session.displayName : 'Operador';
  },

  loginByProfile(profileId, pin, machineId = getActiveMachineId()) {
    const cleanPin = String(pin ?? '').trim();
    const matched = getAllProfilesForMachine(machineId).find(
      (acc) => acc.id === profileId && verifyProfilePin(acc, cleanPin)
    );
    if (!matched) return null;

    const session = toSafeSession(matched);
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // Ignora
    }
    return session;
  },

  login(username, password, machineId = getActiveMachineId()) {
    const cleanUser = String(username ?? '').trim().toLowerCase();
    const cleanPin = String(password ?? '').trim();

    const matched = getAllProfilesForMachine(machineId).find(
      (acc) =>
        (acc.username.toLowerCase() === cleanUser || acc.name.toLowerCase() === cleanUser) &&
        verifyProfilePin(acc, cleanPin)
    );
    if (!matched) return null;
    return this.loginByProfile(matched.id, cleanPin, machineId);
  },

  logout() {
    const prev = this.getSession();
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignora
    }
    return prev;
  }
};
