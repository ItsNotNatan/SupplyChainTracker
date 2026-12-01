/**
 * Converte as tabelas preservadas pela Área do Administrador no mesmo formato
 * de planilhas que o processador principal recebe pelo fluxo de upload.
 *
 * rawRows guarda a aba original inteira, incluindo cabeçalhos agrupados. Isso é
 * importante para ler corretamente os períodos Plan/Prev/Real de Engenharia.
 */
const SHEETS_INICIAL = {
  followUp: [],
  saturacao: [],
  bordomaquina: [],
  comerciais: [],
  prpo: [],
  sourcingPlans: [],
  planejamento: [],
  engenhariaMecanica: [],
  engenhariaControls: [],
  comerciaisSap: []
}

function normalizeSheetName(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Retorna { sheets, importedTableCount } para que a interface possa informar
 * quantas tabelas reconhecidas foram encaminhadas ao processamento.
 */
export function montarPlanilhasDoAdministrador(tables = []) {
  const sheets = {
    ...SHEETS_INICIAL,
    followUp: [],
    saturacao: [],
    bordomaquina: [],
    sourcingPlans: [],
    planejamento: [],
    engenhariaMecanica: [],
    engenhariaControls: [],
    comerciaisSap: []
  }

  let importedTableCount = 0
  const missingOriginalRows = []

  for (const table of tables) {
    const rows = table?.rawRows
    const source = normalizeSheetName(table?.sourceKey)
    const sheetName = normalizeSheetName(table.sheetName)
    const title = normalizeSheetName(table.title)
    let target = null

    if (source === 'comerciais') {
      target = sheets.comerciaisSap
    } else if (source === 'construtivos') {
      if (sheetName.includes('saturacao') || title.includes('saturacao')) {
        target = sheets.saturacao
      } else if (sheetName.includes('follow up') || title.includes('follow up construtivos')) {
        target = sheets.followUp
      }
    } else if (source === 'engenharia') {
      if (sheetName === 'elect splan' || title.includes('eletrica')) {
        target = sheets.engenhariaControls
      } else if (sheetName === 'mech splan' || title.includes('mecanica')) {
        target = sheets.engenhariaMecanica
      }
      // SPLAN.(SITEMFT) é uma aba de apoio e não era consumida pelo
      // processador principal no fluxo tradicional de upload.
    } else if (source === 'manufatura') {
      if (
        sheetName.includes('controle bordomaquina') ||
        sheetName.includes('controle bordo maquina') ||
        title.includes('controle bordomaquina') ||
        title.includes('controle bordo maquina')
      ) {
        target = sheets.bordomaquina
      } else if (sheetName.includes('transmissoes em planejamento') || title.includes('transmissoes em planejamento')) {
        target = sheets.planejamento
      }
      // Controle de gargalo continua disponível para consulta no Administrador,
      // mas não é consumido pelo processador da Visualização nesta versão.
    } else if (source === 'sourcing') {
      target = sheets.sourcingPlans
    }

    if (target) {
      if (!Array.isArray(rows)) {
        missingOriginalRows.push(table?.title || table?.sheetName || 'Tabela sem nome')
        continue
      }

      target.push(rows)
      importedTableCount += 1
    }
  }

  return { sheets, importedTableCount, missingOriginalRows }
}
