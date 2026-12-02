import { useState, useCallback } from 'react'
import * as XLSX from 'xlsx'
import Cabecalho from './componentes/Cabecalho.jsx'
import Inicio from './paginas/Inicio.jsx'
import Visualizacao from './paginas/Visualizacao.jsx'
import CentralOperacoes from './paginas/CentralOperacoes/CentralOperacoes.jsx'
import BancoDeDados from './paginas/BancoDeDados/BancoDeDados.jsx'
import { processarDados, DEMO_SHEETS } from './utils/processamento.js'
import { fetchAllSheets } from './utils/gvizUtils.js'
import { montarPlanilhasDoAdministrador } from './utils/integracaoAdministrador.js'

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

const FILTERS_INICIAIS = {
  palavraChave: '',
  projeto: [],
  linha: [],
  operacao: []
}

export default function App() {
  const [tela, setTela] = useState('central')
  const [fileQueue, setFileQueue] = useState([])
  const [feedback, setFeedback] = useState('')
  const [processedData, setProcessedData] = useState([])
  const [filters, setFilters] = useState(FILTERS_INICIAIS)
  const [uniqueProjetos, setUniqueProjetos] = useState(new Set())
  const [uniqueLinhas, setUniqueLinhas] = useState(new Set())
  const [uniqueOperacoes, setUniqueOperacoes] = useState(new Set())
  const [selectedCard, setSelectedCard] = useState(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [statusCounts, setStatusCounts] = useState({ all: 0, delayed: 0, attention: 0, 'late-complete': 0, complete: 0 })

  const handleAddFiles = useCallback((files) => {
    setFileQueue(previous => {
      const names = new Set(previous.map(file => file.name))
      const newFiles = files.filter(file => !names.has(file.name))
      return [...previous, ...newFiles]
    })
  }, [])

  const handleProcessar = useCallback(async () => {
    if (fileQueue.length === 0) return
    setFeedback(`Lendo ${fileQueue.length} arquivo(s). Por favor, aguarde...`)

    const sheets = {
      ...SHEETS_INICIAL,
      comerciais: [],
      sourcingPlans: [],
      planejamento: [],
      engenhariaMecanica: [],
      engenhariaControls: [],
      comerciaisSap: []
    }

    for (const file of fileQueue) {
      try {
        const workbook = await readExcel(file)
        collectWorkbookSheets(workbook, file.name, sheets)
      } catch (error) {
        console.error('Erro ao ler arquivo:', file.name, error)
        setFeedback(`Não foi possível ler ${file.name}: ${error.message || 'arquivo inválido'}`)
        return
      }
    }

    setFeedback('Cruzando dados...')
    window.setTimeout(() => {
      aplicarResultado(sheets)
      setTela('dashboard')
      setFeedback('')
    }, 300)
  }, [fileQueue])

  const handleProcessSheets = useCallback(async (urls) => {
    setFeedback('Conectando à planilha...')
    try {
      const { sheets, summary } = await fetchAllSheets(urls, message => setFeedback(message))
      const tabsFound = summary.flatMap(item => Object.values(item.found ?? {})).length
      if (tabsFound === 0) {
        setFeedback('Nenhuma aba reconhecida. Confira os nomes das abas e o compartilhamento das planilhas.')
        return
      }

        setFeedback('Cruzando dados...')
      window.setTimeout(() => {
        aplicarResultado(sheets)
        setTela('dashboard')
        setFeedback('')
      }, 300)
    } catch (error) {
      console.error('Erro ao importar planilha:', error)
      setFeedback('Erro ao conectar. Verifique se a planilha está pública e tente novamente.')
    }
  }, [])

  const handleDemo = useCallback(() => {
    setFeedback('Carregando ambiente de demonstração...')
    window.setTimeout(() => {
      aplicarResultado(DEMO_SHEETS)
      setTela('dashboard')
      setFeedback('')
    }, 300)
  }, [])

  const handleSendAdminToDashboard = useCallback(async tables => {
    const { sheets, importedTableCount, missingOriginalRows } =
      montarPlanilhasDoAdministrador(tables)

    if (missingOriginalRows.length) {
      throw new Error(
        'Existem tabelas sem os dados originais das abas. Reimporte os arquivos Excel no Administrador antes de enviar ao Painel.'
      )
    }

    if (!importedTableCount) {
      throw new Error(
        'Nenhuma aba reconhecida pelo processador foi encontrada. Confira se os arquivos esperados foram importados no Administrador.'
      )
    }

    setFeedback('Processando as planilhas importadas no Administrador...')

    try {
      const result = processarDados(sheets)

      if (!result.processedData.length) {
        throw new Error(
          'As planilhas foram lidas, mas não geraram transmissões para a Visualização. Confira se os arquivos de origem contêm identificadores de transmissão ou Projeto, Linha e Operação.'
        )
      }

      setProcessedData(result.processedData)
      setUniqueProjetos(result.uniqueProjetos)
      setUniqueLinhas(result.uniqueLinhas)
      setUniqueOperacoes(result.uniqueOperacoes)
      setFilters(FILTERS_INICIAIS)
      setSelectedCard(null)
      setStatusFilter('all')
      setStatusCounts({ all: 0, delayed: 0, attention: 0, 'late-complete': 0, complete: 0 })
      setTela('dashboard')
    } finally {
      setFeedback('')
    }
  }, [])

  function aplicarResultado(sheets) {
    const result = processarDados(sheets)
    setProcessedData(result.processedData)
    setUniqueProjetos(result.uniqueProjetos)
    setUniqueLinhas(result.uniqueLinhas)
    setUniqueOperacoes(result.uniqueOperacoes)
    setFilters(FILTERS_INICIAIS)
    setSelectedCard(null)
    setStatusFilter('all')
    setStatusCounts({ all: 0, delayed: 0, attention: 0, 'late-complete': 0, complete: 0 })
  }

  const handleClearMonitoringData = useCallback(() => {
    setProcessedData([])
    setUniqueProjetos(new Set())
    setUniqueLinhas(new Set())
    setUniqueOperacoes(new Set())
    setFilters(FILTERS_INICIAIS)
    setSelectedCard(null)
    setFileQueue([])
    setStatusFilter('all')
    setStatusCounts({ all: 0, delayed: 0, attention: 0, 'late-complete': 0, complete: 0 })
  }, [])

  const handleStatusFilterChange = useCallback(key => {
    setStatusFilter(previous => (key === 'all' || previous === key ? 'all' : key))
  }, [])

  const handleStatusCountsChange = useCallback(counts => {
    setStatusCounts(previous => {
      const next = { ...previous, ...counts }
      return Object.keys(next).every(key => next[key] === previous[key]) ? previous : next
    })
  }, [])

  const handleFilterChange = useCallback((field, value) => {
    setFilters(previous => ({ ...previous, [field]: value }))
  }, [])

  return (
    <>
      {tela === 'central' ? (
        <main className="main-content sct-central-main">
          <CentralOperacoes
            hasLoadedData={processedData.length > 0}
            onOpenSupplyChain={() => setTela(processedData.length > 0 ? 'dashboard' : 'upload')}
            onOpenDatabase={() => setTela('database')}
          />
        </main>
      ) : (
        <>
          <Cabecalho
            onHome={() => setTela('central')}
            showStatusKpis={tela === 'dashboard'}
            statusCounts={statusCounts}
            statusFilter={statusFilter}
            onStatusFilterChange={handleStatusFilterChange}
          />
          <main className="main-content">
            {tela === 'upload' && (
              <Inicio
                fileQueue={fileQueue}
                onAddFiles={handleAddFiles}
                onProcess={handleProcessar}
                onDemo={handleDemo}
                feedback={feedback}
                onProcessSheets={handleProcessSheets}
              />
            )}

            {tela === 'dashboard' && (
              <Visualizacao
                processedData={processedData}
                filters={filters}
                onFilterChange={handleFilterChange}
                uniqueProjetos={uniqueProjetos}
                uniqueLinhas={uniqueLinhas}
                uniqueOperacoes={uniqueOperacoes}
                selectedCard={selectedCard}
                statusFilter={statusFilter}
                onStatusFilterChange={handleStatusFilterChange}
                onStatusCountsChange={handleStatusCountsChange}
                onSelectCard={setSelectedCard}
                onCloseModal={() => setSelectedCard(null)}
              />
            )}

            {tela === 'database' && (
              <BancoDeDados
                onBack={() => setTela('central')}
                onSendToDashboard={handleSendAdminToDashboard}
                onClearMonitoringData={handleClearMonitoringData}
                hasMonitoringData={processedData.length > 0}
              />
            )}
          </main>
        </>
      )}
    </>
  )
}

function normalizeSheetName(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function getSheetData(workbook, sheetName) {
  const sheet = workbook.Sheets?.[sheetName]
  return sheet ? sheetToDataWithLinks(sheet) : []
}

function collectWorkbookSheets(workbook, fileName, sheets) {
  const file = normalizeSheetName(fileName)
  const names = workbook.SheetNames || []
  const nameByNormalized = new Map(names.map(name => [normalizeSheetName(name), name]))
  const findName = (...candidates) => {
    for (const candidate of candidates) {
      const normalized = normalizeSheetName(candidate)
      if (nameByNormalized.has(normalized)) return nameByNormalized.get(normalized)
    }
    return null
  }
  const append = (target, name) => {
    if (!name) return
    const rows = getSheetData(workbook, name)
    if (rows.length) target.push(rows)
  }
  const isBackup = name => /\b(bkp|backup|copia)\b/.test(normalizeSheetName(name))

  // Follow-up Construtivos: somente a aba atual "Follow up" e a aba de saturação.
  if (file.includes('construtivo')) {
    append(sheets.followUp, findName('Follow up'))
    append(sheets.saturacao, findName('Saturação', 'Saturacao'))
    return
  }

  // Follow-up Comerciais: utiliza apenas a fotografia mais recente disponível.
  if (file.includes('comerciais') || file.includes('commercial')) {
    const dated = names
      .filter(name => normalizeSheetName(name).startsWith('follow up sap') && !isBackup(name))
      .map(name => {
        const match = normalizeSheetName(name).match(/(\d{1,2})\s+(\d{1,2})$/)
        return { name, stamp: match ? Number(match[2]) * 100 + Number(match[1]) : -1 }
      })
      .sort((a, b) => b.stamp - a.stamp)
    const latest = dated[0]?.name || findName('Follow Up_SAP')
    if (latest) {
      sheets.comerciaisSap.push(getSheetData(workbook, latest))
      sheets.comerciaisSapSheetName = latest
    }
    return
  }

  // Engenharia: as duas abas de planejamento são fontes distintas.
  if (file.includes('main line') || file.includes('ncp') || nameByNormalized.has('elect.splan') || nameByNormalized.has('mech.splan')) {
    append(sheets.engenhariaControls, findName('ELECT.SPLAN'))
    append(sheets.engenhariaMecanica, findName('MECH.SPLAN'))
    return
  }

  // PCP Manufacturing: o controle de Bordo-Máquina é a tabela transacional;
  // a aba de transmissões planejadas complementa os cartões ainda não cadastrados.
  if (file.includes('pcp manufacturing') || nameByNormalized.has('controle bordomaquina')) {
    append(sheets.bordomaquina, findName('CONTROLE BORDOMAQUINA'))
    append(sheets.planejamento, findName('TRANSMISSÕES EM PLANEJAMENTO', 'TRANSMISSOES EM PLANEJAMENTO'))
    return
  }

  // Sourcing Plan pode chegar em um arquivo com a aba nomeada de forma
  // diferente. Se não houver nome reconhecível, usa a primeira aba não-backup.
  if (file.includes('sourcing plan') || file.includes('sourcingplan')) {
    const named = names.find(name => {
      const normalized = normalizeSheetName(name)
      return !isBackup(name) && (normalized.includes('sourcing plan') || normalized.includes('sourcingplan'))
    })
    const fallback = names.find(name => !isBackup(name))
    append(sheets.sourcingPlans, named || fallback)
    return
  }

  // Compatibilidade com outros arquivos: percorre apenas abas relevantes e ignora cópias.
  names.forEach(sheetName => {
    const normalized = normalizeSheetName(sheetName)
    if (isBackup(sheetName)) return
    if (normalized.includes('sourcing plan') || normalized.includes('sourcingplan')) {
      append(sheets.sourcingPlans, sheetName)
    } else if (normalized === 'follow up' || normalized.startsWith('follow up ') || normalized.includes('followup')) {
      append(sheets.followUp, sheetName)
    } else if (normalized.includes('saturacao')) {
      append(sheets.saturacao, sheetName)
    } else if (normalized.includes('bordomaquina') || normalized.includes('bordo maquina')) {
      append(sheets.bordomaquina, sheetName)
    } else if (normalized.includes('transmissoes em planejamento')) {
      append(sheets.planejamento, sheetName)
    } else if (normalized.includes('comerciai') || normalized.includes('poprog')) {
      append(sheets.comerciais, sheetName)
    } else if (normalized.includes('prpo')) {
      sheets.prpo = getSheetData(workbook, sheetName)
    }
  })
}

function sheetToDataWithLinks(sheet) {
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })
  if (!sheet?.['!ref']) return rows

  const range = XLSX.utils.decode_range(sheet['!ref'])
  rows.forEach((row, rowIndex) => {
    if (!Array.isArray(row)) return
    row.forEach((cellValue, columnIndex) => {
      const address = XLSX.utils.encode_cell({
        r: range.s.r + rowIndex,
        c: range.s.c + columnIndex
      })
      const sourceCell = sheet[address]
      const linkTarget = sourceCell?.l?.Target || sourceCell?.l?.target || sourceCell?.l?.Href || sourceCell?.l?.href
      if (linkTarget && /^https?:\/\//i.test(String(linkTarget).trim())) {
        row[columnIndex] = { value: cellValue, link: String(linkTarget).trim() }
      }
    })
  })

  return rows
}

function readExcel(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = event => {
      try {
        resolve(XLSX.read(new Uint8Array(event.target.result), { type: 'array' }))
      } catch (error) {
        reject(error)
      }
    }
    reader.onerror = () => reject(reader.error || new Error(`Não foi possível ler ${file.name}`))
    reader.readAsArrayBuffer(file)
  })
}
