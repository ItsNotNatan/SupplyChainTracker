
import { useEffect, useMemo, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import {
  ArrowLeft, ArrowRight, Upload, Database, FileSpreadsheet, Table, List,
  Search, Download, Trash2, ChevronLeft, ChevronRight, X, CheckCircle2,
  AlertCircle, RefreshCw, FolderOpen
} from 'lucide-react'
import './BancoDeDados.css'

const DB_NAME = 'supply-chain-tracker-admin'
const STORE = 'tabelas'
const PAGE_SIZES = [25, 50, 100]
const SOURCES = [
  ['comerciais', 'Comerciais'],
  ['construtivos', 'Construtivos'],
  ['engenharia', 'Engenharia'],
  ['manufatura', 'Manufatura'],
  ['sourcing', 'Sourcing Plan']
]

const normalize = value => String(value ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[_-]+/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim()

function identifySource(fileName) {
  const name = normalize(fileName)

  if (name.includes('follow up comerciais') || name.includes('follow up comercial')) {
    return { key: 'comerciais', label: 'Comerciais' }
  }

  if (name.includes('construtivo')) {
    return { key: 'construtivos', label: 'Construtivos' }
  }

  if (name.includes('main line') || name.includes('ncp') || name.includes('brbcbbb42')) {
    return { key: 'engenharia', label: 'Engenharia' }
  }

  if (name.includes('pcp manufacturing') || name.includes('pcp manufatura')) {
    return { key: 'manufatura', label: 'Manufatura' }
  }

  if (name.includes('sourcing plan') || name.includes('sourcingplan')) {
    return { key: 'sourcing', label: 'Sourcing Plan' }
  }

  return null
}

function findSheet(names, aliases) {
  const byName = new Map(names.map(name => [normalize(name), name]))

  for (const alias of aliases) {
    const found = byName.get(normalize(alias))
    if (found) return found
  }

  return null
}

function getSheetDefinitions(workbook, source) {
  const names = workbook.SheetNames || []
  const output = []

  const add = (name, title, kind = 'principal', headerRow = null) => {
    if (name && !output.some(item => item.name === name)) {
      output.push({ name, title, kind, headerRow })
    }
  }

  if (source.key === 'comerciais') {
    const snapshots = names.filter(name => {
      const normalized = normalize(name)
      return normalized.startsWith('follow up sap') &&
        !/backup|bkp|copia/.test(normalized)
    })

    const dateValue = name => {
      const match = normalize(name).match(/(\d{1,2})\s+(\d{1,2})$/)
      return match ? Number(match[2]) * 100 + Number(match[1]) : -1
    }

    const latest = snapshots.sort(
      (a, b) => dateValue(b) - dateValue(a)
    )[0] || findSheet(names, ['Follow Up_SAP'])

    add(latest, 'Acompanhamento comercial', 'principal', 5)
  }

  if (source.key === 'construtivos') {
    add(
      findSheet(names, ['Follow up']),
      'Follow-up construtivos',
      'principal',
      2
    )

    add(
      findSheet(names, ['Saturação', 'Saturacao']),
      'Saturação de fornecedores',
      'apoio',
      2
    )

    add(
      findSheet(names, ['Responsáveis', 'Responsaveis']),
      'Responsáveis por fornecedor',
      'apoio',
      1
    )
  }

  if (source.key === 'engenharia') {
    add(
      findSheet(names, ['ELECT.SPLAN']),
      'Planejamento de Engenharia — Elétrica',
      'principal',
      11
    )

    add(
      findSheet(names, ['MECH.SPLAN']),
      'Planejamento de Engenharia — Mecânica',
      'principal',
      11
    )

    add(
      findSheet(names, ['SPLAN.(SITEMFT)']),
      'Planejamento Site / Manufacturing',
      'apoio',
      11
    )
  }

  if (source.key === 'manufatura') {
    add(
      findSheet(names, ['CONTROLE BORDOMAQUINA', 'CONTROLE BORDO MAQUINA']),
      'Controle Bordo-Máquina',
      'principal',
      3
    )

    add(
      findSheet(names, ['TRANSMISSÕES EM PLANEJAMENTO', 'TRANSMISSOES EM PLANEJAMENTO']),
      'Transmissões em planejamento',
      'apoio',
      5
    )

    add(
      findSheet(names, ['CONTROLE DE GARGALO']),
      'Controle de gargalo',
      'apoio',
      2
    )
  }

  if (source.key === 'sourcing') {
    const name = names.find(item =>
      normalize(item).includes('sourcing plan')
    ) || names.find(item => !/backup|bkp|copia/i.test(normalize(item)))

    add(name, 'Sourcing Plan', 'principal', null)
  }

  return output
}

function cellText(value) {
  if (value == null) return ''

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toLocaleDateString('pt-BR')
  }

  if (typeof value === 'object') {
    if ('v' in value) return cellText(value.v)
    if ('value' in value) return cellText(value.value)
    return JSON.stringify(value)
  }

  return String(value).replace(/\u0000/g, '').trim()
}

function findHeaderRow(rows) {
  let best = -1
  let bestScore = -1

  for (let i = 0; i < Math.min(rows.length, 40); i += 1) {
    const values = (rows[i] || []).map(cellText).filter(Boolean)

    if (values.length < 3) continue

    const textCount = values.filter(value => /[a-zá-ú]/i.test(value)).length
    const uniqueCount = new Set(values.map(normalize)).size
    const score = values.length * 10 + textCount * 2 + uniqueCount * .1

    if (score > bestScore) {
      best = i
      bestScore = score
    }
  }

  return best
}

function buildTable(workbook, file, source, definition) {
  const sheet = workbook.Sheets?.[definition.name]

  if (!sheet?.['!ref']) return null

  const range = XLSX.utils.decode_range(sheet['!ref'])

  const rows = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: '',
    raw: false,
    blankrows: true
  })

  // Preserva também a aba original completa para o processamento da
  // Visualização. A prévia tabular abaixo não contém todos os níveis de
  // cabeçalho (por exemplo, Planejado/Previsto/Realizado em Engenharia).
  const rawRows = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: '',
    blankrows: true
  })

  rawRows.forEach((row, rowIndex) => {
    if (!Array.isArray(row)) return

    row.forEach((cellValue, columnIndex) => {
      const address = XLSX.utils.encode_cell({
        r: range.s.r + rowIndex,
        c: range.s.c + columnIndex
      })
      const sourceCell = sheet[address]
      const linkTarget = sourceCell?.l?.Target || sourceCell?.l?.target || sourceCell?.l?.Href || sourceCell?.l?.href

      if (linkTarget && /^https?:\/\//i.test(String(linkTarget).trim())) {
        row[columnIndex] = {
          value: cellValue,
          link: String(linkTarget).trim()
        }
      }
    })
  })

  // Usa a linha conhecida de cada planilha real.
  // Para abas não mapeadas, procura automaticamente.
  const headerIndex = Number.isInteger(definition.headerRow)
    ? definition.headerRow - range.s.r - 1
    : findHeaderRow(rows)

  if (headerIndex < 0 || headerIndex >= rows.length) return null

  let columnCount = (rows[headerIndex] || []).length

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    columnCount = Math.max(columnCount, (rows[i] || []).length)
  }

  columnCount = Math.min(Math.max(columnCount, 1), 120)

  const used = new Map()

  const columns = Array.from({ length: columnCount }, (_, index) => {
    const base = cellText(rows[headerIndex]?.[index]) || `Coluna ${index + 1}`
    const count = (used.get(base) || 0) + 1

    used.set(base, count)

    return count === 1 ? base : `${base} (${count})`
  })

  const records = []

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const values = Array.from(
      { length: columnCount },
      (_, col) => cellText(rows[i]?.[col])
    )

    if (values.some(Boolean)) {
      records.push({
        rowNumber: range.s.r + i + 1,
        values
      })
    }
  }

  const sheetKey = normalize(definition.name).replace(/\s+/g, '-')

  return {
    id: `${source.key}__${sheetKey}`,
    sourceKey: source.key,
    sourceLabel: source.label,
    sourceName: file.name,
    sheetName: definition.name,
    title: definition.title,
    kind: definition.kind,
    importedAt: new Date().toISOString(),
    headerRow: range.s.r + headerIndex + 1,
    columns,
    records,
    rawRows,
    rowCount: records.length,
    columnCount: columns.length
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      return reject(new Error('Armazenamento local indisponível neste navegador.'))
    }

    const request = indexedDB.open(DB_NAME, 1)

    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: 'id' })
      }
    }

    request.onsuccess = () => resolve(request.result)

    request.onerror = () => reject(
      request.error || new Error('Não foi possível abrir o armazenamento local.')
    )
  })
}

async function readSavedTables() {
  const db = await openDb()

  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, 'readonly')
      .objectStore(STORE)
      .getAll()

    request.onsuccess = () => {
      db.close()
      resolve(request.result || [])
    }

    request.onerror = () => {
      db.close()
      reject(request.error)
    }
  })
}

async function saveTables(tables) {
  if (!tables.length) return

  const db = await openDb()

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')

    tables.forEach(table => {
      tx.objectStore(STORE).put(table)
    })

    tx.oncomplete = () => {
      db.close()
      resolve()
    }

    tx.onerror = () => {
      db.close()
      reject(tx.error || new Error('Falha ao salvar os dados localmente.'))
    }
  })
}

async function removeSavedTable(id) {
  const db = await openDb()

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')

    tx.objectStore(STORE).delete(id)

    tx.oncomplete = () => {
      db.close()
      resolve()
    }

    tx.onerror = () => {
      db.close()
      reject(tx.error)
    }
  })
}

async function clearSavedTables() {
  const db = await openDb()

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')

    tx.objectStore(STORE).clear()

    tx.oncomplete = () => {
      db.close()
      resolve()
    }

    tx.onerror = () => {
      db.close()
      reject(tx.error)
    }
  })
}

function downloadCsv(table) {
  const quote = value => `"${String(value ?? '').replace(/"/g, '""')}"`

  const csv = [
    table.columns.map(quote).join(';'),
    ...table.records.map(row => row.values.map(quote).join(';'))
  ].join('\r\n')

  const url = URL.createObjectURL(
    new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' })
  )

  const link = document.createElement('a')

  link.href = url
  link.download = `${normalize(table.title).replace(/\s+/g, '-') || 'tabela'}.csv`
  link.click()

  URL.revokeObjectURL(url)
}

function importedDate(value) {
  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short'
      })
}

export default function BancoDeDados({ onBack, onSendToDashboard, onClearMonitoringData, hasMonitoringData = false }) {
  const inputRef = useRef(null)

  const [tables, setTables] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [selectedRow, setSelectedRow] = useState(null)
  const [sourceFilter, setSourceFilter] = useState('todos')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [sendingToDashboard, setSendingToDashboard] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const [storageWarning, setStorageWarning] = useState('')

  useEffect(() => {
    let active = true

    readSavedTables()
      .then(saved => {
        if (!active) return

        saved.sort((a, b) =>
          a.sourceLabel.localeCompare(b.sourceLabel, 'pt-BR')
        )

        setTables(saved)
        setSelectedId(saved[0]?.id || '')
      })
      .catch(err => active && setStorageWarning(err.message))
      .finally(() => active && setLoading(false))

    return () => {
      active = false
    }
  }, [])

  const visibleTables = useMemo(
    () => sourceFilter === 'todos'
      ? tables
      : tables.filter(table => table.sourceKey === sourceFilter),
    [tables, sourceFilter]
  )

  const currentTable = tables.find(table => table.id === selectedId) || null

  const foundRows = useMemo(() => {
    if (!currentTable) return []

    const term = normalize(search)

    return term
      ? currentTable.records.filter(row =>
          normalize(row.values.join(' ')).includes(term)
        )
      : currentTable.records
  }, [currentTable, search])

  const pages = Math.max(1, Math.ceil(foundRows.length / pageSize))
  const currentPage = Math.min(page, pages)
  const start = (currentPage - 1) * pageSize
  const rowsOnPage = foundRows.slice(start, start + pageSize)

  const selectedRecord = currentTable?.records.find(
    row => row.rowNumber === selectedRow
  ) || null

  const totals = useMemo(() => ({
    sources: new Set(tables.map(table => table.sourceKey)).size,
    tables: tables.length,
    rows: tables.reduce((sum, table) => sum + table.rowCount, 0),
    columns: tables.reduce((sum, table) => sum + table.columnCount, 0)
  }), [tables])

  useEffect(() => {
    setPage(1)
    setSelectedRow(null)
  }, [selectedId, search, pageSize])

  useEffect(() => {
    if (
      visibleTables.length &&
      !visibleTables.some(table => table.id === selectedId)
    ) {
      setSelectedId(visibleTables[0].id)
    }
  }, [visibleTables, selectedId])

  async function importFiles(files) {
    if (!files.length) return

    setBusy(true)
    setError('')
    setFeedback(`Preparando a leitura de ${files.length} arquivo(s)...`)

    const imported = []
    const warnings = []

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i]
        const source = identifySource(file.name)

        if (!source) {
          warnings.push(`${file.name}: nome de arquivo não reconhecido.`)
          continue
        }

        setFeedback(`Lendo ${file.name} (${i + 1}/${files.length})...`)

        const workbook = XLSX.read(
          new Uint8Array(await file.arrayBuffer()),
          { type: 'array', cellDates: true }
        )

        const definitions = getSheetDefinitions(workbook, source)

        if (!definitions.length) {
          warnings.push(`${file.name}: abas esperadas não encontradas.`)
          continue
        }

        definitions.forEach(definition => {
          const table = buildTable(workbook, file, source, definition)

          if (table) {
            imported.push(table)
          } else {
            warnings.push(
              `${file.name} / ${definition.name}: cabeçalho não identificado.`
            )
          }
        })
      }

      if (!imported.length) {
        setError(
          warnings.join(' ') ||
          'Nenhuma tabela foi encontrada nos arquivos selecionados.'
        )
        return
      }

      const merged = new Map(tables.map(table => [table.id, table]))

      imported.forEach(table => {
        merged.set(table.id, table)
      })

      const next = [...merged.values()].sort(
        (a, b) =>
          a.sourceLabel.localeCompare(b.sourceLabel, 'pt-BR') ||
          a.title.localeCompare(b.title, 'pt-BR')
      )

      setTables(next)
      setSelectedId(imported[0].id)
      setSourceFilter('todos')
      setSearch('')
      setPage(1)

      setFeedback(
        `${imported.length} tabela(s) criada(s) a partir das abas reconhecidas.`
      )

      try {
        await saveTables(imported)
        setStorageWarning('')
      } catch (err) {
        setStorageWarning(
          `Dados carregados nesta sessão, mas não salvos para a próxima visita: ${err.message}`
        )
      }

      if (warnings.length) {
        setError(warnings.join(' '))
      }
    } catch (err) {
      console.error('Falha ao ler planilhas:', err)

      setError(
        err.message || 'Não foi possível processar os arquivos selecionados.'
      )
    } finally {
      setBusy(false)

      if (inputRef.current) {
        inputRef.current.value = ''
      }
    }
  }

  async function handleImport(event) {
    await importFiles(Array.from(event.target.files || []))
  }

  async function handleSendToDashboard() {
    if (!tables.length || !onSendToDashboard) return

    const tablesWithoutOriginalRows = tables.filter(
      table => !Array.isArray(table.rawRows)
    )

    if (tablesWithoutOriginalRows.length) {
      setError(
        'As planilhas salvas anteriormente não possuem todos os cabeçalhos originais necessários ao Painel. Reimporte os arquivos Excel nesta Área do Administrador uma vez e, depois, clique novamente em “Enviar para Visualização”.'
      )
      return
    }

    setSendingToDashboard(true)
    setError('')

    try {
      await onSendToDashboard(tables)
    } catch (err) {
      setError(err?.message || 'Não foi possível enviar os dados para a Visualização.')
      setSendingToDashboard(false)
    }
  }

  async function handleDelete(table) {
    if (!window.confirm(`Remover a tabela "${table.title}" desta área?`)) {
      return
    }

    try {
      await removeSavedTable(table.id)

      const next = tables.filter(item => item.id !== table.id)

      setTables(next)
      setSelectedId(next[0]?.id || '')
      setFeedback(`Tabela "${table.title}" removida.`)
    } catch (err) {
      setError(err.message || 'Não foi possível remover a tabela.')
    }
  }

  async function handleClearMonitoringData() {
    if (!hasMonitoringData || !onClearMonitoringData) return

    const confirmed = window.confirm(
      'Apagar os dados atualmente carregados no Painel de Monitoramento? As planilhas e tabelas importadas na Área do Administrador serão preservadas.'
    )
    if (!confirmed) return

    try {
      onClearMonitoringData()
      setError('')
      setFeedback('Dados do Monitoramento apagados. As tabelas da Área do Administrador foram preservadas.')
    } catch (err) {
      setError(err.message || 'Não foi possível apagar os dados do Monitoramento.')
    }
  }

  async function handleClear() {
    if (
      !tables.length ||
      !window.confirm('Apagar todas as tabelas importadas e salvas na Área do Administrador neste navegador? Esta ação não pode ser desfeita.')
    ) {
      return
    }

    try {
      await clearSavedTables()

      setTables([])
      setSelectedId('')
      setFeedback('Base administrativa limpa.')
    } catch (err) {
      setError(err.message || 'Não foi possível limpar a base administrativa.')
    }
  }

  const loadedFileCount = new Set(tables.map(table => table.sourceName).filter(Boolean)).size
  const sourceSummary = SOURCES.map(([key, label]) => {
    const sourceTables = tables.filter(table => table.sourceKey === key)
    const files = Array.from(new Set(sourceTables.map(table => table.sourceName).filter(Boolean)))
    return { key, label, sourceTables, files }
  })

  return (
    <section className="sct-admin-page sct-admin-simple-page">
      <header className="sct-admin-header">
        <div className="sct-admin-heading">
          <button
            className="sct-admin-back"
            type="button"
            onClick={onBack}
            title="Voltar"
          >
            <ArrowLeft size={17} />
          </button>

          <div className="sct-admin-title-icon">
            <Database size={25} />
          </div>

          <div>
            <span className="sct-admin-eyebrow">SUPPLY CHAIN TRACKER</span>
            <h1>Área do Administrador</h1>
            <p>Carregamento das bases utilizadas pelo Monitoramento.</p>
          </div>
        </div>

        <div className="sct-admin-actions sct-admin-simple-actions">
          <label className={`sct-admin-import ${busy || sendingToDashboard ? 'disabled' : ''}`}>
            {busy ? <RefreshCw className="spin" size={16} /> : <Upload size={16} />}
            {busy ? 'Importando...' : 'Importar planilhas'}
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".xlsx,.xls,.xlsm,.xlsb,.csv"
              disabled={busy || sendingToDashboard}
              onChange={handleImport}
            />
          </label>

          <button
            className="sct-admin-send"
            type="button"
            onClick={handleSendToDashboard}
            disabled={!tables.length || busy || sendingToDashboard}
          >
            {sendingToDashboard ? <RefreshCw className="spin" size={15} /> : <ArrowRight size={15} />}
            {sendingToDashboard ? 'Atualizando...' : 'Atualizar Monitoramento'}
          </button>

          <button
            className="sct-admin-clear"
            type="button"
            onClick={handleClearMonitoringData}
            disabled={!hasMonitoringData || busy || sendingToDashboard}
            title="Apaga os dados carregados no Monitoramento e preserva as planilhas importadas"
          >
            <Trash2 size={15} /> Apagar Monitoramento
          </button>

          <button
            className="sct-admin-clear"
            type="button"
            onClick={handleClear}
            disabled={!tables.length || busy || sendingToDashboard}
            title="Apaga todas as planilhas armazenadas nesta Área do Administrador"
          >
            <Trash2 size={15} /> Limpar base local
          </button>
        </div>
      </header>

      <section className="sct-admin-simple-intro">
        <div className="sct-admin-simple-intro-icon"><Upload size={22} /></div>
        <div>
          <strong>Importe os arquivos atualizados</strong>
          <p>
            Selecione os arquivos Excel recebidos. O sistema reconhece as fontes e suas abas automaticamente.
            Depois, use “Atualizar Monitoramento” para processar os dados carregados.
          </p>
        </div>
      </section>

      {feedback && (
        <div className="sct-admin-message success">
          <CheckCircle2 size={16} /> {feedback}
        </div>
      )}

      {error && (
        <div className="sct-admin-message error">
          <AlertCircle size={16} />
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Fechar aviso">
            <X size={15} />
          </button>
        </div>
      )}

      {storageWarning && (
        <div className="sct-admin-message warning">
          <AlertCircle size={16} /> {storageWarning}
        </div>
      )}

      <div className="sct-admin-simple-summary">
        <div className="sct-admin-simple-stat">
          <strong>{loadedFileCount}</strong>
          <span>Arquivos carregados</span>
        </div>
        <div className="sct-admin-simple-stat">
          <strong>{totals.sources}</strong>
          <span>Fontes reconhecidas</span>
        </div>
        <div className="sct-admin-simple-stat">
          <strong>{totals.tables}</strong>
          <span>Abas importadas</span>
        </div>
      </div>

      <section className="sct-admin-source-overview" aria-label="Status das fontes importadas">
        <div className="sct-admin-source-overview-heading">
          <div>
            <strong>Fontes de dados</strong>
            <p>Confira se os arquivos necessários foram carregados.</p>
          </div>
          {loading && <span className="sct-admin-loading-label"><RefreshCw className="spin" size={14} /> Carregando...</span>}
        </div>

        <div className="sct-admin-source-grid">
          {sourceSummary.map(source => (
            <article
              key={source.key}
              className={`sct-admin-source-card ${source.files.length ? 'is-loaded' : 'is-pending'}`}
            >
              <div className="sct-admin-source-card-top">
                <strong>{source.label}</strong>
                {source.files.length ? <CheckCircle2 size={18} /> : <span className="sct-admin-source-pending-dot" />}
              </div>
              <span className="sct-admin-source-state">
                {source.files.length
                  ? `${source.files.length} arquivo(s) · ${source.sourceTables.length} aba(s)`
                  : 'Aguardando importação'}
              </span>
              {source.files.length > 0 && (
                <small title={source.files.join('\n')}>
                  {source.files.length <= 2
                    ? source.files.join(' · ')
                    : `${source.files.slice(0, 2).join(' · ')} · +${source.files.length - 2} arquivo(s)`}
                </small>
              )}
            </article>
          ))}
        </div>
      </section>

      <footer className="sct-admin-footer">
        O carregamento é feito pela pessoa responsável pela atualização das bases. Nesta versão, os arquivos ficam armazenados localmente neste navegador.
      </footer>
    </section>
  )
}

function Stat({ icon: Icon, label, value }) {
  return (
    <div className="sct-admin-stat">
      <span><Icon size={17} /></span>
      <div>
        <strong>{value}</strong>
        <small>{label}</small>
      </div>
    </div>
  )
}
