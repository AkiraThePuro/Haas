// ============================================================================
// CONFIGURAÇÃO DAS MÁQUINAS HAAS 1, HAAS 2 E HAAS 3 (20 TORRES CADA)
// [EDITE AQUI]: Nomes, códigos e quantidade padrão de torres por máquina Haas.
// ============================================================================

export const HAAS_MACHINES = [
  { id: 'haas-1', name: 'Haas 1', shortName: 'H1', defaultTurrets: 20 },
  { id: 'haas-2', name: 'Haas 2', shortName: 'H2', defaultTurrets: 20 },
  { id: 'haas-3', name: 'Haas 3', shortName: 'H3', defaultTurrets: 20 }
];

const ACTIVE_MACHINE_KEY = 'perto_haas_active_machine_v1';

export function getActiveMachineId() {
  try {
    const saved = localStorage.getItem(ACTIVE_MACHINE_KEY);
    if (HAAS_MACHINES.some((m) => m.id === saved)) return saved;
  } catch {
    // Ignora
  }
  return 'haas-1';
}

export function setActiveMachineId(machineId) {
  if (!HAAS_MACHINES.some((m) => m.id === machineId)) return 'haas-1';
  try {
    localStorage.setItem(ACTIVE_MACHINE_KEY, machineId);
  } catch {
    // Ignora
  }
  return machineId;
}

export function getActiveMachine(machineId = getActiveMachineId()) {
  return HAAS_MACHINES.find((m) => m.id === machineId) || HAAS_MACHINES[0];
}
