// ============================================================================
// CENTRAL DE TEXTOS, RÓTULOS E LIMITES — HAAS 1, 2 E 3 (T1–T20) | PERTO S.A.
// [EDITE AQUI]: Altere textos, títulos, limites ou presets em um só lugar.
// ============================================================================

export const APP_CONTENT = {
  // [EDITE AQUI]: Identidade corporativa (Perto S.A. + Haas 1/2/3)
  companyName: 'Perto S.A.',
  companyTagline: 'Tecnologia para Bancos e Varejo • Grupo Digicon',
  appName: 'Haas',
  appBadge: 'Receitas',
  appSubtitle: 'Receitas de Peças • Haas 1, 2 e 3',
  defaultAccentColor: '#dc2626',
  backupFilePrefix: 'perto-haas-backup',

  // [EDITE AQUI]: Quantidade inicial de torres de cada Haas no 1º acesso (20 torres T1-T20)
  totalTurrets: 20,
  turretPrefix: 'T',

  // [EDITE AQUI]: Limites de segurança do armazenamento local
  maxHistoryItems: 200,
  maxBackupBytes: 2 * 1024 * 1024, // 2 MB

  // [EDITE AQUI]: Nomes das abas — Receitas de Peças é a tela principal da Haas!
  tabs: [
    { id: 'presets', label: 'Receitas', icon: 'layers' },
    { id: 'turrets', label: 'Torres', icon: 'grid' },
    { id: 'catalog', label: 'Catálogo', icon: 'wrench' },
    { id: 'events', label: 'Eventos', icon: 'clock' },
    { id: 'leadership', label: 'Liderança', icon: 'shield' },
    { id: 'owner', label: 'Controle', icon: 'sliders' }
  ],

  statuses: {
    ok: { label: 'OK / Pronta', short: 'OK' },
    warn: { label: 'Desgastada', short: 'Atenção' },
    danger: { label: 'Trocar / Quebrada', short: 'Trocar' },
    empty: { label: 'Vazia', short: 'Vazia' }
  },

  historyActions: {
    mounted: 'Montada',
    updated: 'Atualizada',
    cleared: 'Esvaziada',
    swapped: 'Trocada (Swap)',
    turret_added: 'Torre Criada',
    turret_deleted: 'Torre Excluída'
  },

  filters: {
    all: 'Todas',
    occupied: 'Ocupadas',
    empty: 'Vazias',
    alert: 'Atenção'
  },

  labels: {
    installBtn: 'Instalar',
    searchPlaceholder: 'Buscar torre (ex: T12) ou ferramenta (ex: broca, M8)...',
    catalogSearchPlaceholder: 'Filtrar ferramentas do catálogo...',
    emptyTurretText: 'Sem ferramenta',
    emptyTurretHint: 'Toque para escolher ferramenta',
    saveBtn: 'Salvar na Torre',
    clearTurretBtn: 'Esvaziar Torre',
    swapBtn: 'Trocar',
    swapOffsetNote: 'Corretores H/D permanecem fixos em cada torre física.',
    cancelBtn: 'Cancelar',
    addToolBtn: 'Nova Ferramenta',
    exportBackupBtn: 'Exportar Backup (.json)',
    importBackupBtn: 'Importar Backup (.json)',
    restoreDefaultToolsBtn: 'Restaurar Catálogo Padrão',
    clearCacheBtn: 'Limpar Cache Offline',
    resetThemeBtn: 'Resetar Cores Padrão',
    exportLogsBtn: 'Exportar Logs',
    offlineNotice: 'Modo Offline ativo — seus dados continuam salvando localmente.',
    updateNotice: 'Nova versão do aplicativo pronta.',
    updateAction: 'Atualizar'
  },

  accentPresets: [
    { name: 'Vermelho Haas', primary: '#dc2626', hover: '#ef4444' },
    { name: 'Azul Perto', primary: '#005ca9', hover: '#0284c7' },
    { name: 'Laranja Usinagem', primary: '#f97316', hover: '#fb923c' },
    { name: 'Azul CNC', primary: '#3b82f6', hover: '#60a5fa' },
    { name: 'Verde CNC', primary: '#10b981', hover: '#34d399' },
    { name: 'Amarelo Alerta', primary: '#eab308', hover: '#facc15' }
  ],

  openSource: {
    license: 'MIT (Código Aberto)',
    repoUrl: 'https://github.com/AkiraThePuro/haas',
    securityFacts: [
      'Código-fonte 100% aberto, legível e auditável (Licença MIT).',
      'Zero dependências externas em produção (dependencies: {}).',
      'Zero envio de dados para servidores externos na internet — sem rastreadores ou telemetria.',
      'Sincronização opcional 100% local (Wi-Fi/LAN) exclusivamente com o PC MetalMaker (M&M) da fábrica.'
    ]
  }
};
