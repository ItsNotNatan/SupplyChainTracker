import { useState, useCallback } from 'react'
import Cabecalho from './componentes/Cabecalho.jsx'
import Visualizacao from './paginas/Visualizacao.jsx'
import CentralOperacoes from './paginas/CentralOperacoes/CentralOperacoes.jsx'
import BancoDeDados from './paginas/BancoDeDados/BancoDeDados.jsx'
import { processarDados } from './utils/processamento.js'
import { montarPlanilhasDoAdministrador } from './utils/integracaoAdministrador.js'

const FILTERS_INICIAIS = {
  palavraChave: '',
  projeto: [],
  linha: [],
  operacao: []
}

const STATUS_COUNTS_INICIAIS = {
  all: 0,
  delayed: 0,
  attention: 0,
  'late-complete': 0,
  complete: 0
}

export default function App() {
  const [tela, setTela] = useState('central')
  const [processedData, setProcessedData] = useState([])
  const [filters, setFilters] = useState(FILTERS_INICIAIS)
  const [uniqueProjetos, setUniqueProjetos] = useState(new Set())
  const [uniqueLinhas, setUniqueLinhas] = useState(new Set())
  const [uniqueOperacoes, setUniqueOperacoes] = useState(new Set())
  const [selectedCard, setSelectedCard] = useState(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [statusCounts, setStatusCounts] = useState(STATUS_COUNTS_INICIAIS)

  // A Área do Administrador é a única entrada de planilhas do sistema.
  // Depois da importação, este callback atualiza o Painel de Monitoramento.
  const handleSendAdminToDashboard = useCallback(async tables => {
    const { sheets, importedTableCount, missingOriginalRows } =
      montarPlanilhasDoAdministrador(tables)

    if (missingOriginalRows.length) {
      throw new Error(
        'Existem tabelas sem os dados originais das abas. Reimporte os arquivos Excel no Administrador antes de atualizar o Monitoramento.'
      )
    }

    if (!importedTableCount) {
      throw new Error(
        'Nenhuma aba reconhecida pelo processador foi encontrada. Confira se os arquivos esperados foram importados no Administrador.'
      )
    }

    const result = processarDados(sheets)

    if (!result.processedData.length) {
      throw new Error(
        'As planilhas foram lidas, mas não geraram transmissões para o Monitoramento. Confira se os arquivos de origem contêm identificadores de transmissão ou Projeto, Linha e Operação.'
      )
    }

    setProcessedData(result.processedData)
    setUniqueProjetos(result.uniqueProjetos)
    setUniqueLinhas(result.uniqueLinhas)
    setUniqueOperacoes(result.uniqueOperacoes)
    setFilters(FILTERS_INICIAIS)
    setSelectedCard(null)
    setStatusFilter('all')
    setStatusCounts(STATUS_COUNTS_INICIAIS)
    setTela('dashboard')
  }, [])

  const handleClearMonitoringData = useCallback(() => {
    setProcessedData([])
    setUniqueProjetos(new Set())
    setUniqueLinhas(new Set())
    setUniqueOperacoes(new Set())
    setFilters(FILTERS_INICIAIS)
    setSelectedCard(null)
    setStatusFilter('all')
    setStatusCounts(STATUS_COUNTS_INICIAIS)
  }, [])

  const handleStatusFilterChange = useCallback(key => {
    setStatusFilter(previous => (
      key === 'all' || previous === key ? 'all' : key
    ))
  }, [])

  const handleStatusCountsChange = useCallback(counts => {
    setStatusCounts(previous => {
      const next = { ...previous, ...counts }
      return Object.keys(next).every(key => next[key] === previous[key])
        ? previous
        : next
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
            // O Monitoramento abre diretamente, sem passar pela antiga tela de upload.
            onOpenSupplyChain={() => setTela('dashboard')}
            // A importação de planilhas acontece exclusivamente no Administrador.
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
