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

function getProjectNameFromFile(fileName) {
  // O nome do projeto vem exclusivamente do nome do arquivo importado.
  // Não removemos códigos, descrições ou sufixos existentes no nome.
  return String(fileName ?? '').trim().replace(/\.[^.]+$/, '').trim()
}

/**
 * Encaminha ao Monitoramento somente a aba ELECT.SPLAN dos arquivos BRB.
 * Cada tabela preserva os metadados do arquivo para identificar o projeto e
 * localizar corretamente o cabeçalho e as colunas originais do Excel.
 */
export function montarPlanilhasDoAdministrador(tables = []) {
  const sheets = { ...SHEETS_INICIAL }
  let importedTableCount = 0
  const missingOriginalRows = []

  for (const table of tables) {
    const source = normalizeSheetName(table?.sourceKey)
    const sheetName = normalizeSheetName(table?.sheetName)

    if (source !== 'sourcing' || sheetName !== 'elect splan') continue

    const rows = table?.rawRows
    const projectName = getProjectNameFromFile(table?.sourceName)

    if (!Array.isArray(rows)) {
      missingOriginalRows.push(table?.title || table?.sheetName || 'Tabela sem nome')
      continue
    }

    if (!projectName) {
      missingOriginalRows.push(table?.title || table?.sheetName || 'Arquivo sem nome')
      continue
    }

    sheets.sourcingPlans.push({
      rows,
      sourceName: table.sourceName,
      projectName,
      sheetName: table.sheetName,
      headerRow: table.headerRow,
      rangeStartRow: table.rangeStartRow ?? 0,
      rangeStartColumn: table.rangeStartColumn ?? 0
    })
    importedTableCount += 1
  }

  return { sheets, importedTableCount, missingOriginalRows }
}
