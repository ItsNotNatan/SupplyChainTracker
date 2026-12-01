
import { Hash, PenTool, Package, Settings, Factory, Folder } from 'lucide-react'
import { getTheme } from '../utils/formatadores.js'

const STAGES_MAP = [
  { key: 'Engenharia', label: 'Engenharia', icon: PenTool },
  { key: 'Comerciais', label: 'Comerciais', icon: Package },
  { key: 'Construtivos', label: 'Construtivos', icon: Settings },
  { key: 'Manufatura', label: 'Manufatura', icon: Factory }
]

export default function CardTransmissao({ card, onSelect, index = 0 }) {
  return (
    <article
      className="card transmission-card"
      style={{ animationDelay: `${Math.min(index * 40, 480)}ms` }}
    >
      <div className="card-header transmission-card-header">
        <span
          className="transmission-card-kind"
          title={card.virtual ? 'Agrupamento virtual por operação' : 'Transmissão'}
        >
          <Folder size={15} />
        </span>

        <span className="card-tag card-tag-quantity transmission-card-quantity">
          <Hash className="icon-inline" /> Qtd: {card.qtd || 1}
        </span>
      </div>

      <h3 className="card-title transmission-title">{card.id}</h3>

      <p className="card-desc">
        <strong>Descrição:</strong> {card.descricao || 'Não informada'}
      </p>

      <div className="card-stages" aria-label="Status das classes">
        {STAGES_MAP.map(({ key, label, icon: StageIcon }) => {
          const isEngineering = key === 'Engenharia'
          const theme = getTheme(card.stages?.[key])
          const StatusIcon = theme.Icon

          return (
            <button
              key={key}
              type="button"
              className={`stage-box ${isEngineering ? 'engineering-no-overall-status' : theme.c}`}
              style={{
                appearance: 'none',
                WebkitAppearance: 'none',
                width: '100%',
                font: 'inherit',
                color: 'inherit',
                cursor: 'pointer',
                textAlign: 'center'
              }}
              onClick={() => onSelect?.({ ...card, _initialTab: key })}
              title={`Abrir somente ${label}`}
              aria-label={`Abrir ${label} da transmissão ${card.id}`}
            >
              <span className="stage-title">{label}</span>

              <span
                className="stage-status"
                aria-label={isEngineering ? 'Status individual por entregável' : `Status ${theme.t}`}
              >
                <StageIcon className="stage-department-icon" />
                {!isEngineering && <StatusIcon className="stage-status-icon" />}
              </span>
            </button>
          )
        })}
      </div>
    </article>
  )
}
