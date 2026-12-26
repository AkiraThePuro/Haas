# GUIA DE CONTROLE — Haas 1, 2 e 3 (T1–T20) | Perto S.A.

## 1. Mapa do Código
| O que deseja mudar | Arquivo |
|---|---|
| Máquinas Haas 1, 2 e 3 e número padrão de torres (`20`) | `src/config/machines.js` e `src/config/content.js` |
| Cores, tema vermelho Haas, fontes e bordas | `src/config/theme.css` |
| Catálogo completo de 445 ferramentas CNC | `src/config/defaultTools.js` |
| Perfis padrão Netflix (Douglas, Henrique, Manutenção, TI) | `src/config/leadership.js` |
| Sincronização 24h com M&M (MetalMaker Desktop) | `src/services/mmSyncService.js` |
| Banco IndexedDB isolado por máquina (`haas-1`, `haas-2`, `haas-3`) | `src/services/idbDriver.js` e `src/services/storageService.js` |

## 2. Como Rodar no PC e Testar no Celular / Tablet
```powershell
npm.cmd install
npm.cmd run dev
```
Abra o endereço `http://<IP-DO-SEU-PC>:5173` no celular/tablet conectado ao mesmo Wi-Fi.

## 3. Como Conectar ao M&M (MetalMaker) 24h
1. Abra a aba **Controle** no app **Haas**.
2. Em **0. Conexão 24h com MetalMaker**, digite o endereço exibido no topo do M&M (ex: `http://192.168.0.107:3840`) e toque em **Conectar**.
3. Os perfis Netflix, permissões por máquina (`Haas 1`, `Haas 2`, `Haas 3`), auditoria e sinais `M30` de desgaste passarão a sincronizar ao vivo!

## 4. Como Gerar o APK Android de Graça
Suba a pasta `haas-app` para um repositório GitHub (ex: `AkiraThePuro/haas`) e execute **Actions → Gerar APK Android (Haas 1, 2 e 3)** para baixar o `Haas-1-2-3-APK`. Ele instala lado a lado com o app **Doosan** (`com.perto.haasmanager`).
