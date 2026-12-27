import { useTranslation } from 'react-i18next';
import { ExportError, type ExportErrorKey } from './errors';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CircleAlert,
  Download,
  FileCode2,
  Home,
  Layers,
  Link2,
  Maximize,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import { BoardSvg } from './BoardSvg';
import { SettingsPanel } from './SettingsPanel';
import { importBoard, type Board } from './import';
import { suggestedSettings, updateSettings, type Settings } from './settings';
import { draw, pt } from './drawing';
import { download, saveSvg } from './save';
import './style.css';

const emptyBoard: Board = {
  cols: 10,
  rows: 10,
  problem: { marks: [], issues: [] },
  solution: { marks: [], issues: [] },
};

function hasAnswer(board: Board) {
  return board.solution.marks.length > 0 || board.solution.issues.length > 0;
}

const format = (mm: number) => Number(mm.toFixed(2));

export default function SvgExportApp() {
  const { t, i18n } = useTranslation();
  const japanese = i18n.language.startsWith('ja');
  const [board, setBoard] = useState(emptyBoard);
  const [answer, setAnswer] = useState(false);
  const [url, setUrl] = useState('');
  const [loadError, setError] = useState<ExportErrorKey>();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [customSettings, setCustomSettings] = useState<Settings>();
  const settings = useMemo(() => customSettings ?? suggestedSettings(board), [customSettings, board]);
  const [zoom, setZoom] = useState(100);
  const [name, setName] = useState('sample');
  const svg = useRef<SVGSVGElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ w: 480, h: 480 });

  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: r }]) => setArea({ w: r.width, h: r.height }));
    observer.observe(view.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  const drawing = useMemo(() => {
    try {
      return draw(board, settings, answer);
    } catch (e) {
      if (e instanceof ExportError) return null;
      throw e;
    }
  }, [board, settings, answer]);
  const error = loadError ?? (drawing ? undefined : 'print.error.geometry');
  const scale = drawing
    ? (Math.min((area.w - 72) / drawing.width, (area.h - 72) / drawing.height) * zoom) / 100
    : 1;
  const layerNames = { problem: t('print.problem'), solution: t('print.solution') };
  const describeIssues = (layer: keyof typeof layerNames) =>
    board[layer].issues.map(({ name, count }) => t('print.issue', { layer: layerNames[layer], name, count }));
  const issues = [...describeIssues('problem'), ...(answer ? describeIssues('solution') : [])];
  const blocked = !!(busy || error || issues.length || url.trim());

  function load(sample: boolean) {
    try {
      const next = sample ? emptyBoard : importBoard(url);
      setBoard(next);
      setName(sample ? 'sample' : 'puzzle');
      setError(undefined);
      setUrl('');
      setZoom(100);
      setAnswer(hasAnswer(next) && !next.solution.issues.length);
      if (sample) setCustomSettings(undefined);
      setNotice('');
    } catch (e) {
      setError(e instanceof ExportError ? e.key : 'print.error.decode');
    }
  }

  function changeRole(index: number) {
    const marks = [...board.problem.marks];
    const item = marks[index];
    if ('points' in item || item.kind === 'circle' || item.kind === 'symbol' || item.kind === 'specialNumber')
      return;
    if ('text' in item) {
      setNotice(item.kind === 'label' ? t('print.asClue') : t('print.asLabel'));
      marks[index] = { ...item, kind: item.kind === 'label' ? 'clue' : 'label' };
    } else {
      setNotice(item.kind === 'shade' ? t('print.asWriteIn') : t('print.asShade'));
      marks[index] = { ...item, kind: item.kind === 'shade' ? 'writeIn' : 'shade' };
    }
    setBoard({ ...board, problem: { ...board.problem, marks } });
  }

  async function save(kind: 'pdf' | 'svg') {
    if (blocked || !drawing) return;
    const base = name.trim().replace(/[\\/:*?"<>|]/g, '_') || 'puzzle';
    const filename = base + (answer ? '-solution.' : '-problem.') + kind;
    setBusy(true);
    try {
      if (kind === 'svg') download(saveSvg(svg.current!), filename);
      else {
        const { makePdf } = await import('./pdf');
        const bytes = await makePdf(drawing, undefined, layerNames);
        download(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), filename);
      }
      setNotice(t('print.saved', { filename }));
    } catch (e) {
      setNotice(e instanceof ExportError ? t(e.key, e.values) : t('print.error.export'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sx" lang={i18n.language}>
      <title>{t('print.title') + ' | Puzzle Kit'}</title>
      <header className="sx-head">
        <a href="/" aria-label={t('print.home')}>
          <Home size={17} aria-hidden />
          Puzzle Kit
        </a>
        <h1>{t('print.title')}</h1>
        <div className="sx-actions">
          <button
            className="sx-link"
            type="button"
            lang={japanese ? 'en' : 'ja'}
            aria-label={japanese ? 'English' : '日本語'}
            onClick={() => {
              setNotice('');
              void i18n.changeLanguage(japanese ? 'en' : 'ja');
            }}
          >
            {japanese ? 'EN' : 'JA'}
          </button>
          <button className="btn-office" disabled={blocked} onClick={() => save('svg')}>
            <FileCode2 size={17} />
            SVG
          </button>
          <button className="btn-office-primary" disabled={blocked} onClick={() => save('pdf')}>
            <Download size={17} />
            {busy ? t('print.saving') : t('print.savePdf')}
          </button>
        </div>
      </header>
      <main>
        <form
          className="sx-import"
          onSubmit={(e) => {
            e.preventDefault();
            load(false);
          }}
        >
          <label htmlFor="sx-url">Penpa+ URL</label>
          <div className="sx-input input-office">
            <Link2 size={17} />
            <input
              id="sx-url"
              value={url}
              spellCheck={false}
              autoComplete="off"
              placeholder={t('print.placeholder')}
              onChange={(e) => {
                setUrl(e.target.value);
                setError(undefined);
              }}
            />
            {url && (
              <button
                type="button"
                aria-label={t('print.clear')}
                onClick={() => {
                  setError(undefined);
                  setUrl('');
                }}
              >
                <X size={15} />
              </button>
            )}
          </div>
          <button className="btn-office" disabled={!url.trim()}>
            {t('print.load')}
            <ArrowRight size={16} />
          </button>
          <button type="button" className="sx-link" onClick={() => load(true)}>
            {t('print.showSample')}
          </button>
        </form>
        {(error || issues.length > 0) && (
          <div className="sx-warning" role="alert">
            <CircleAlert size={18} />
            {error ? t(error) : t('print.unsupported', { issues: issues.join(japanese ? '、' : ', ') })}
          </div>
        )}
        <div className="sx-workspace">
          <div className="sx-preview">
            <div className="sx-bar panel-header">
              <div className="sx-info">
                <h2>{t('print.preview')}</h2>
                {board === emptyBoard && <span>{t('print.sample')}</span>}
                <small>{t('print.dimensions', { cols: board.cols, rows: board.rows })}</small>
              </div>
              <div className="sx-switch">
                <button
                  className={answer ? 'btn-office' : 'btn-office-primary'}
                  aria-pressed={!answer}
                  onClick={() => setAnswer(false)}
                >
                  {t('print.problemOnly')}
                </button>
                <button
                  className={answer ? 'btn-office-primary' : 'btn-office'}
                  disabled={!hasAnswer(board)}
                  aria-pressed={answer}
                  onClick={() => setAnswer(true)}
                >
                  {t('print.withSolution')}
                </button>
              </div>
            </div>
            <div className="sx-stage" ref={view}>
              {drawing && (
                <div
                  className="sx-sheet"
                  style={{ width: drawing.width * scale, height: drawing.height * scale }}
                >
                  <BoardSvg drawing={drawing} svgRef={svg} onMark={changeRole} />
                </div>
              )}
            </div>
            <div className="sx-status">
              <div>
                <Layers size={15} />
                {answer ? t('print.both') : t('print.problemOnly')}
              </div>
              {drawing && (
                <span>
                  {format(drawing.width / pt)} × {format(drawing.height / pt)} mm
                </span>
              )}
              <div className="sx-zoom">
                <button
                  aria-label={t('print.zoomOut')}
                  disabled={zoom <= 50}
                  onClick={() => setZoom(zoom - 25)}
                >
                  <Minus size={15} />
                </button>
                <output>{zoom}%</output>
                <button
                  aria-label={t('print.zoomIn')}
                  disabled={zoom >= 300}
                  onClick={() => setZoom(zoom + 25)}
                >
                  <Plus size={15} />
                </button>
                <button aria-label={t('print.fit')} onClick={() => setZoom(100)}>
                  <Maximize size={15} />
                </button>
              </div>
            </div>
            <div className="sx-details">
              <label>
                {t('print.filename')}
                <input
                  className="input-office"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={90}
                />
              </label>
              <span>{answer ? '-solution' : '-problem'}</span>
              <small>
                {t('print.counts', {
                  problem: board.problem.marks.length,
                  solution: board.solution.marks.length,
                })}
              </small>
            </div>
            <p className="sx-hint">
              {!answer && board.solution.issues.length
                ? t('print.unsupportedSolution')
                : !hasAnswer(board)
                  ? t('print.noSolution')
                  : t('print.roleHint')}
            </p>
          </div>
          <SettingsPanel
            value={settings}
            update={(patch) => setCustomSettings(updateSettings(settings, patch))}
            reset={() => setCustomSettings(undefined)}
            notify={setNotice}
          />
        </div>
      </main>
      {notice && (
        <div className="sx-toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}
