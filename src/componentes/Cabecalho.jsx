import {
  Home, Folder, AlertCircle, Calendar, Check, CheckCheck
} from 'lucide-react'

const STATUS_KPIS = [
  { key: 'all', tone: 'total', Icon: Folder, tooltip: 'Quantidade total de transmissões' },
  { key: 'delayed', tone: 'delayed', Icon: AlertCircle, tooltip: 'Em atraso' },
  { key: 'attention', tone: 'attention', Icon: Calendar, tooltip: 'Progresso previsto nos próximos sete dias' },
  { key: 'late-complete', tone: 'late-complete', Icon: Check, tooltip: 'Concluído com atraso' },
  { key: 'complete', tone: 'complete', Icon: CheckCheck, tooltip: 'Concluído no prazo' }
]

function BrandLogo({ className = '' }) {
  // O arquivo PNG oficial nao veio na exportacao recebida. O projeto ja possui
  // estilos para o fallback tipografico, portanto nao dependemos de um asset ausente.
  return (
    <span
      className={`header-comau-wordmark ${className}`.trim()}
      role="img"
      aria-label="COMAU"
    >
      COMAU
    </span>
  )
}

export { BrandLogo }

export default function Cabecalho({
  onHome,
  showStatusKpis = false,
  statusCounts = {},
  statusFilter = 'all',
  onStatusFilterChange
}) {
  return (
    <header className="app-header">
      <div className="header-title-wrapper">
        <BrandLogo className="header-logo-img" />
        <h1 className="header-title">
          SUPPLY CHAIN <span className="brand-tracker">TRACKER</span>
        </h1>
      </div>

      <div className="app-header-actions">
        {showStatusKpis && (
          <div className="header-status-kpis" aria-label="Indicadores de transmissões">
            {STATUS_KPIS.map(({ key, tone, Icon, tooltip }) => (
              <button
                key={key}
                type="button"
                className={`header-status-kpi header-status-kpi--${tone}${statusFilter === key ? ' is-selected' : ''}`}
                onClick={() => onStatusFilterChange?.(key)}
                title={tooltip}
                aria-label={`${tooltip}: ${statusCounts[key] ?? 0}. Clique para filtrar.`}
                aria-pressed={statusFilter === key}
              >
                <Icon size={15} strokeWidth={2.2} aria-hidden="true" />
                <strong>{statusCounts[key] ?? 0}</strong>
              </button>
            ))}
          </div>
        )}

        <button type="button" className="header-home-btn" onClick={onHome} aria-label="Ir para a página inicial">
          <Home size={17} />
          <span>Página inicial</span>
        </button>
      </div>
    </header>
  )
}