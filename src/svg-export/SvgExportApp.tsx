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
  const [board, setBoard] = useState(emptyBoard);
  const [answer, setAnswer] = useState(false);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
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

  const drawing = useMemo(() => draw(board, settings, answer), [board, settings, answer]);
  const scale = (Math.min((area.w - 72) / drawing.width, (area.h - 72) / drawing.height) * zoom) / 100;
  const issues = [
    ...board.problem.issues.map((msg) => '問題の' + msg),
    ...(answer ? board.solution.issues.map((msg) => '解答の' + msg) : []),
  ];
  const blocked = !!(busy || error || issues.length || url.trim());

  function load(sample: boolean) {
    try {
      const next = sample ? emptyBoard : importBoard(url);
      setBoard(next);
      setName(sample ? 'sample' : 'puzzle');
      setError('');
      setUrl('');
      setZoom(100);
      setAnswer(hasAnswer(next) && !next.solution.issues.length);
      if (sample) setCustomSettings(undefined);
      setNotice('');
    } catch (e) {
      setError(e instanceof Error ? e.message : '読み込めませんでした。');
    }
  }

  function changeRole(index: number) {
    const marks = [...board.problem.marks];
    const item = marks[index];
    if ('points' in item || item.kind === 'circle' || item.kind === 'symbol' || item.kind === 'specialNumber')
      return;
    if ('text' in item) {
      setNotice(item.kind === 'label' ? '中央のヒントに変更しました' : '解答指定文字に変更しました');
      marks[index] = { ...item, kind: item.kind === 'label' ? 'clue' : 'label' };
    } else {
      setNotice(item.kind === 'shade' ? '書き込み欄に変更しました' : '問題の黒マスに変更しました');
      marks[index] = { ...item, kind: item.kind === 'shade' ? 'writeIn' : 'shade' };
    }
    setBoard({ ...board, problem: { ...board.problem, marks } });
  }

  async function save(kind: 'pdf' | 'svg') {
    if (blocked) return;
    const base = name.trim().replace(/[\\/:*?"<>|]/g, '_') || 'puzzle';
    const filename = base + (answer ? '-solution.' : '-problem.') + kind;
    setBusy(true);
    try {
      if (kind === 'svg') download(saveSvg(svg.current!), filename);
      else {
        const { makePdf } = await import('./pdf');
        const bytes = await makePdf(drawing);
        download(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), filename);
      }
      setNotice(filename + ' を書き出しました');
    } catch (e) {
      setNotice('書き出せませんでした。' + (e instanceof Error ? e.message : '設定を確認してください。'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sx" lang="ja">
      <title>盤面の書き出し | Puzzle Kit</title>
      <header className="sx-head">
        <a href="/" aria-label="Puzzle Kit ホーム">
          <Home size={17} aria-hidden />
          Puzzle Kit
        </a>
        <h1>盤面の書き出し</h1>
        <div className="sx-actions">
          <button className="btn-office" disabled={blocked} onClick={() => save('svg')}>
            <FileCode2 size={17} />
            SVG
          </button>
          <button className="btn-office-primary" disabled={blocked} onClick={() => save('pdf')}>
            <Download size={17} />
            {busy ? '作成中…' : 'PDFを保存'}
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
              placeholder="Penpa+ の編集用URLを貼り付け"
              onChange={(e) => {
                setUrl(e.target.value);
                setError('');
              }}
            />
            {url && (
              <button
                type="button"
                aria-label="URLをクリア"
                onClick={() => {
                  setError('');
                  setUrl('');
                }}
              >
                <X size={15} />
              </button>
            )}
          </div>
          <button className="btn-office" disabled={!url.trim()}>
            読み込む
            <ArrowRight size={16} />
          </button>
          <button type="button" className="sx-link" onClick={() => load(true)}>
            サンプルを表示
          </button>
        </form>
        {(error || issues.length > 0) && (
          <div className="sx-warning" role="alert">
            <CircleAlert size={18} />
            {error ||
              '未対応の要素があります（' +
                issues.join('、') +
                '）。欠落を防ぐため、この版の保存を停止しています。'}
          </div>
        )}
        <div className="sx-workspace">
          <div className="sx-preview">
            <div className="sx-bar panel-header">
              <div className="sx-info">
                <h2>プレビュー</h2>
                {board === emptyBoard && <span>サンプル</span>}
                <small>
                  {board.cols} × {board.rows} マス
                </small>
              </div>
              <div className="sx-switch">
                <button
                  className={answer ? 'btn-office' : 'btn-office-primary'}
                  aria-pressed={!answer}
                  onClick={() => setAnswer(false)}
                >
                  問題のみ
                </button>
                <button
                  className={answer ? 'btn-office-primary' : 'btn-office'}
                  disabled={!hasAnswer(board)}
                  aria-pressed={answer}
                  onClick={() => setAnswer(true)}
                >
                  解答入り
                </button>
              </div>
            </div>
            <div className="sx-stage" ref={view}>
              <div
                className="sx-sheet"
                style={{ width: drawing.width * scale, height: drawing.height * scale }}
              >
                <BoardSvg drawing={drawing} svgRef={svg} onMark={changeRole} />
              </div>
            </div>
            <div className="sx-status">
              <div>
                <Layers size={15} />
                {answer ? '問題 ＋ 解答' : '問題のみ'}
              </div>
              <span>
                {format(drawing.width / pt)} × {format(drawing.height / pt)} mm
              </span>
              <div className="sx-zoom">
                <button aria-label="縮小" disabled={zoom <= 50} onClick={() => setZoom(zoom - 25)}>
                  <Minus size={15} />
                </button>
                <output>{zoom}%</output>
                <button aria-label="拡大" disabled={zoom >= 300} onClick={() => setZoom(zoom + 25)}>
                  <Plus size={15} />
                </button>
                <button aria-label="全体を表示" onClick={() => setZoom(100)}>
                  <Maximize size={15} />
                </button>
              </div>
            </div>
            <div className="sx-details">
              <label>
                ファイル名
                <input
                  className="input-office"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={90}
                />
              </label>
              <span>{answer ? '-solution' : '-problem'}</span>
              <small>
                問題 {board.problem.marks.length}件 · 解答 {board.solution.marks.length}件
              </small>
            </div>
            <p className="sx-hint">
              {!answer && board.solution.issues.length
                ? '解答に未対応の要素があります。問題のみ保存できます。'
                : !hasAnswer(board)
                  ? '解答データがありません。解答を含めるには編集用URLを使ってください。'
                  : '問題の文字や塗りをクリックすると、役割を切り替えられます。'}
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
