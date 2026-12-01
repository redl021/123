import menuBg from '../assets/images/tactical_menu_bg.jpg';
import styles from './GameShell.module.css';

interface TitleOverlayProps {
  viewMode: 'fps3d' | 'topdown25d';
  onChangeViewMode: (mode: 'fps3d' | 'topdown25d') => void;
  onOpenStash: () => void;
  onStart: () => void;
}

export function TitleOverlay({
  viewMode,
  onChangeViewMode,
  onOpenStash,
  onStart,
}: TitleOverlayProps) {
  return (
    <div className={styles.titleBackdrop}>
      {/* Cinematic Tactical Hideout Background Image */}
      <div
        className={styles.titleBgImage}
        style={{ backgroundImage: `url(${menuBg})` }}
      />
      <div className={styles.titleVignette} />

      {/* Top Tactical Status Bar */}
      <div className={styles.titleTopBar}>
        <div className={styles.titleBadge}>
          <span className={styles.titleBadgeDot} />
          <span>ПРОТОКОЛ: ЭКСТРАКЦИЯ</span>
        </div>
        <div className={styles.titleStatusRight}>
          <span>ТЕРМИНАЛ ЧВК</span>
          <span className={styles.titleStatusSep}>|</span>
          <span className={styles.titleStatusAccent}>ОПЕРАЦИЯ ГОТОВА</span>
        </div>
      </div>

      {/* Main Content */}
      <div className={styles.titleContent}>
        <svg
          width="468"
          height="92"
          viewBox="0 0 468 92"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Pixel Extraction"
          className="max-w-full h-auto"
        >
          <rect
            x="2"
            y="8"
            width="64"
            height="64"
            rx="4"
            fill="#17201B"
            stroke="#D99B26"
            strokeWidth="2"
          />
          <path
            d="M16 40H52M34 22V58"
            stroke="#5EA87B"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <circle cx="34" cy="40" r="11" fill="#222E28" stroke="#EBB03C" strokeWidth="2.5" />
          <circle cx="34" cy="40" r="3.5" fill="#EBB03C" />
          <path d="M34 40L48 28" stroke="#EBB03C" strokeWidth="2" strokeLinecap="round" />

          <text
            x="84"
            y="38"
            fill="#EEF2EE"
            fontFamily="Chakra Petch, sans-serif"
            fontSize="30"
            fontWeight="700"
            letterSpacing="2"
          >
            PIXEL EXTRACTION
          </text>
          <text
            x="84"
            y="64"
            fill="#98A89D"
            fontFamily="JetBrains Mono, monospace"
            fontSize="11.5"
            fontWeight="500"
            letterSpacing="0.5"
          >
            ТАКТИЧЕСКИЙ ЭКСТРАКШН-ШУТЕР · ПРОЦЕДУРНЫЕ СЕКТОРА
          </text>
        </svg>

        <div className={styles.titleActions}>
          <button
            type="button"
            data-start="true"
            className={styles.primaryButton}
            onClick={onStart}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
            Запустить рейд
          </button>

          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => onChangeViewMode(viewMode === 'fps3d' ? 'topdown25d' : 'fps3d')}
            title="Переключить режим камеры"
          >
            {viewMode === 'fps3d' ? 'Режим: 3D От 1-го лица' : 'Режим: 2.5D Тактика'}
          </button>

          <button
            type="button"
            data-testid="open-stash-btn"
            className={styles.secondaryButton}
            onClick={onOpenStash}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7" />
              <rect x="14" y="3" width="7" height="7" />
              <rect x="14" y="14" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" />
            </svg>
            Убежище и Торговцы
          </button>

          {typeof window !== 'undefined' && window.location.protocol !== 'file:' && (
            <a
              href="/download/pixel-extraction.html"
              download="pixel-extraction.html"
              className={styles.secondaryButton}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Скачать .HTML
            </a>
          )}
        </div>
      </div>

      {/* Bottom Hint Line */}
      <div className={styles.controlHintLine}>
        WASD Ходьба · Shift Спринт · ПКМ Прицел · ЛКМ Огонь · R Зарядка · J Клин · L Фонарь · I Рюкзак · C Оружейная · E Действие
      </div>
    </div>
  );
}
