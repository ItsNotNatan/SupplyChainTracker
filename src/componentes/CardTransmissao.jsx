import { Hash, PenTool, Package, Settings, Factory, Folder } from 'lucide-react'
import { getTheme } from '../utils/formatadores.js'

const STAGES_MAP = [
  { key: 'Engenharia', label: 'Engenharia', icon: PenTool },
  { key: 'Comerciais', label: 'Comerciais', icon: Package },
  { key: 'Construtivos', label: 'Construtivos', icon: Settings },
  { key: 'Manufatura', label: 'Manufatura', icon: Factory }
]

export default function CardTransmissao({ card, onSelect, index = 0 }) {
  const handleKeyDown = event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect(card)
    }
  }

  return (
    <article
      className="card transmission-card"
      onClick={() => onSelect(card)}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
      aria-label={`Abrir ${card.virtual ? 'materiais da operação' : 'transmissão'} ${card.id}`}
      style={{ animationDelay: `${Math.min(index * 40, 480)}ms` }}
    >
      <div className="card-header transmission-card-header">
        <span className="transmission-card-kind" title={card.virtual ? 'Agrupamento virtual por operação' : 'Transmissão'}>
          <Folder size={15} />
        </span>
        <span className="card-tag card-tag-quantity transmission-card-quantity">
          <Hash className="icon-inline" /> Qtd: {card.qtd || 1}
        </span>
      </div>

      {/* O nome da transmissão permanece em destaque, sem o prefixo ID: e sem caixa ao redor. */}
      <h3 className="card-title transmission-title">{card.id}</h3>

      <p className="card-desc"><strong>Descrição:</strong> {card.descricao || 'Não informada'}</p>

      <div className="card-stages" aria-label="Status das classes">
        {STAGES_MAP.map(({ key, label, icon: StageIcon }) => {
          const isEngineering = key === 'Engenharia'
          const theme = getTheme(card.stages?.[key])
          const StatusIcon = theme.Icon
          return (
            <div
              key={key}
              className={`stage-box ${isEngineering ? 'engineering-no-overall-status' : theme.c}`}
              title={isEngineering ? 'Engenharia: indicadores individuais por entregável' : `${label}: ${theme.t}`}
            >
              <span className="stage-title">{label}</span>
              <div className="stage-status" aria-label={isEngineering ? 'Status individual por entregável' : `Status ${theme.t}`}>
                <StageIcon className="stage-department-icon" />
                {!isEngineering && <StatusIcon className="stage-status-icon" />}
              </div>
            </div>
          )
        })}
      </div>
    </article>
  )
}
