import { download } from './save';
import { useRef, useState } from 'react';
import { FileDown, FileUp, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { fields, fonts, parseSettings, presetChanges, presets, type Field, type Settings } from './settings';

interface Props {
  value: Settings;
  update: (patch: Partial<Settings>) => void;
  notify: (message: string) => void;
  reset: () => void;
}

function Numeric({
  field,
  label,
  value,
  update,
}: Omit<Props, 'notify' | 'reset'> & { field: Field; label: string }) {
  const [, min, max, step, unit] = fields[field];
  const [draft, setDraft] = useState<string>();
  return (
    <span className="sx-field input-office">
      {unit === '%' && field !== 'opacity' && (
        <span className="sx-ink" style={{ backgroundColor: 'hsl(0 0% ' + (100 - value[field]) + '%)' }} />
      )}
      <input
        type="number"
        aria-label={label}
        value={draft ?? value[field]}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const n = e.target.valueAsNumber;
          setDraft(e.target.value);
          if (Number.isFinite(n) && n >= min && n <= max) update({ [field]: n });
        }}
        onBlur={(e) => {
          const n = e.target.valueAsNumber;
          if (Number.isFinite(n)) update({ [field]: Math.max(min, Math.min(max, n)) });
          setDraft(undefined);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      <span>{unit}</span>
    </span>
  );
}

const tabs = ['基本', '線・塗り', '文字'];
export function SettingsPanel({ value: s, update, notify, reset }: Props) {
  const [tab, setTab] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const number = (field: Field, label: string) => (
    <Numeric key={field} field={field} label={label} value={s} update={update} />
  );
  const row = (label: string, field: Field, k?: Field) => (
    <div className="sx-row">
      <span>{label}</span>
      {number(field, label + (k ? 'の太さ' : ''))}
      {k && number(k, label + 'のK濃度')}
    </div>
  );
  const font = (field: 'labelFont' | 'clueFont', label: string) => (
    <label className="sx-row">
      <span>書体</span>
      <select
        className="select-office"
        aria-label={label + 'の書体'}
        value={s[field]}
        onChange={(e) => update({ [field]: e.target.value })}
      >
        {Object.entries(fonts).map(([id, f]) => (
          <option value={id} key={id}>
            {f.label}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <aside className="sx-options">
      <div className="sx-option-head panel-header">
        <SlidersHorizontal size={17} />
        <h2>書き出し設定</h2>
        <button
          className="sx-link"
          onClick={() => {
            reset();
            notify('書き出し設定を初期値に戻しました');
          }}
        >
          <RotateCcw size={14} />
          初期化
        </button>
      </div>
      <div className="sx-tabs">
        {tabs.map((t, i) => (
          <button
            className={i === tab ? 'ribbon-tab active' : 'ribbon-tab'}
            key={t}
            aria-pressed={i === tab}
            onClick={() => setTab(i)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="sx-fields" key={tab}>
        {tab === 0 && (
          <>
            <section>
              <h3>マスのサイズ</h3>
              <div className="sx-sizes">
                {['基本', '数字・カナ', '漢字'].map((label, i) => (
                  <button
                    key={label}
                    className={s.cell === 8 + i * 2 ? 'btn-office-primary' : 'btn-office'}
                    aria-pressed={s.cell === 8 + i * 2}
                    onClick={() => update({ cell: 8 + i * 2 })}
                  >
                    <b>
                      {8 + i * 2} <small>mm</small>
                    </b>
                    {label}
                  </button>
                ))}
              </div>
              {row('マスの一辺', 'cell')}
              {row('外側の余白', 'margin')}
            </section>
            <section>
              <h3>解き方</h3>
              <select
                className="select-office w-full"
                aria-label="解き方"
                value={s.preset}
                onChange={(e) => update(presetChanges(e.target.value as Settings['preset']))}
              >
                {Object.entries(presets).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
              <p>解き方に合わせて内罫と解答線を調整します。数字・文字の記入には10 mmを推奨します。</p>
            </section>
            <section>
              <h3>内罫の種類</h3>
              <div className="sx-line-choice">
                {[false, true].map((dashed) => (
                  <button
                    key={String(dashed)}
                    className={s.dashed === dashed ? 'btn-office-primary' : 'btn-office'}
                    aria-pressed={s.dashed === dashed}
                    onClick={() => update({ dashed, gridK: dashed ? 60 : 80 })}
                  >
                    <span style={{ borderTopStyle: dashed ? 'dashed' : 'solid' }} />
                    {dashed ? '破線' : '実線'}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h3>PDFのグループ化</h3>
              <select
                className="select-office w-full"
                aria-label="PDFのグループ化"
                value={s.pdfGrouping}
                onChange={(e) => update({ pdfGrouping: e.target.value as Settings['pdfGrouping'] })}
              >
                <option value="nested">種類・行・列ごと（標準）</option>
                <option value="layers">問題・解答ごと</option>
                <option value="none">なし（クリッピングパスなし）</option>
              </select>
              <p>
                PDFの問題・解答レイヤーはどの設定でも保持します。標準では複数の要素をまとめ、パス1本だけのグループや同じ内容の二重グループを省きます。
              </p>
            </section>
          </>
        )}
        {tab === 1 && (
          <>
            <section>
              <h3>
                問題の線 <small>線幅 / K濃度</small>
              </h3>
              <label className="sx-check">
                <input
                  type="checkbox"
                  checked={s.gridFrame}
                  onChange={(e) => update({ gridFrame: e.target.checked })}
                />
                外枠を内罫と同じにする
              </label>
              {!s.gridFrame && (
                <>
                  {row('外枠', 'frame', 'frameK')}
                  <p>外枠はマスの外側に、内部の太線はマスの境界を中心に描きます。</p>
                </>
              )}
              {row('内罫', 'grid', 'gridK')}
              {row('問題の太線', 'border', 'borderK')}
              {s.dashed && (
                <>
                  {row('破線の長さ', 'dash')}
                  {row('破線の間隔', 'gap')}
                  <label className="sx-check">
                    <input
                      type="checkbox"
                      checked={s.align}
                      onChange={(e) => update({ align: e.target.checked })}
                    />
                    破線を格子点に合わせて調整
                  </label>
                </>
              )}
            </section>
            <section>
              <h3>
                塗り <small>K濃度</small>
              </h3>
              {row('書き込み欄', 'writeInK')}
              {row('問題の黒マス', 'problemK')}
              {row('解答の黒マス', 'shadeK')}
            </section>
            <section>
              <h3>
                解答の線 <small>線幅 / K濃度</small>
              </h3>
              <label className="sx-check">
                <input
                  type="checkbox"
                  checked={s.joinLines}
                  onChange={(e) => update({ joinLines: e.target.checked })}
                />
                連続する線を1本のパスにまとめる
              </label>
              {row('辺の線', 'edge', 'edgeK')}
              {row('中央線', 'center', 'centerK')}
              {row('中央線の不透明度', 'opacity')}
            </section>
          </>
        )}
        {tab === 2 && (
          <>
            <section>
              <h3>ヒント・解答の文字</h3>
              {font('clueFont', 'ヒント')}
              {row('ヒントのサイズ', 'clueSize')}
              {row('ヒントのK濃度', 'clueK')}
              <p>標準サイズはマスの一辺に連動します。丸の中や矢印付きの数字などは収まるよう縮小します。</p>
            </section>
            <section>
              <h3>数字</h3>
              <label className="sx-check w-full">
                <input
                  type="checkbox"
                  checked={s.fullWidthDigits}
                  onChange={(e) => update({ fullWidthDigits: e.target.checked })}
                />
                数字を全角にする
              </label>
              <label className="sx-check">
                <input
                  type="checkbox"
                  checked={s.autoDigitOutline}
                  onChange={(e) => update({ autoDigitOutline: e.target.checked })}
                />
                縁取り幅を自動調整
              </label>
              {s.autoDigitOutline ? (
                <p>
                  通常の数字は {s.digitOutline.toFixed(2)}{' '}
                  pt。マス幅と数字の配置に合わせ、丸内やコンパスは縁取りなしにします。
                </p>
              ) : (
                <>
                  {row('数字の縁取り幅', 'digitOutline')}
                  <p>数字だけの欄に文字と同じ色の線を付けます。0 ptで縁取りを外せます。</p>
                </>
              )}
            </section>
            <section>
              <h3>解答指定文字</h3>
              {font('labelFont', '解答指定文字')}
              {row('指定文字のサイズ', 'labelSize')}
              {row('指定文字のK濃度', 'labelK')}
              {row('辺からの距離', 'inset')}
              <p>問題の文字をクリックすると、中央のヒントと隅の解答指定文字を切り替えられます。</p>
            </section>
            <section>
              <p>
                PDFに使用文字を埋め込みます。Illustratorで文字を編集するときは同じ書体を有効にしてください。
              </p>
            </section>
          </>
        )}
      </div>
      <div className="sx-config">
        <button className="btn-office" onClick={() => input.current?.click()}>
          <FileUp size={16} />
          設定を読込
        </button>
        <button
          className="btn-office"
          onClick={() =>
            download(
              new Blob([JSON.stringify({ version: 1, settings: s }, null, 2)], { type: 'application/json' }),
              'puzzle-print.json',
            )
          }
        >
          <FileDown size={16} />
          設定を保存
        </button>
        <input
          ref={input}
          hidden
          type="file"
          accept=".json"
          aria-label="設定JSON"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              update(parseSettings(await file.text()));
              notify('書き出し設定を読み込みました');
            } catch {
              notify('設定を読み込めません。この画面で保存したJSONを指定してください。');
            }
          }}
        />
      </div>
    </aside>
  );
}
