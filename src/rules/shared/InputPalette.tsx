import { Eraser } from 'lucide-react';
import { useMemo } from 'react';
import { moveColor } from '../../rule-kit/shared/moveEntries';
import { branches } from '../../rule-kit/shared/marks';
import type { InputView } from '../../rule-kit/shared/actions';
import { answerChoices, chooseClue, clueTools, directions, lixTypes, locationOf, mirrorLetters, numberRange, valueLabels } from '../../rule-kit/shared/tools';
import { useInputs, type CommonInputs } from './context';
import { diagram } from './diagram';
import { toolName } from './labels';
import { InputFields } from './InputFields';

type Props = { inputs: CommonInputs; view: InputView };

function Clues({ inputs, view }: Props) {
  const { choice, setChoice, erase, english: en } = inputs;
  const { api, board, spec } = view;
  const { tool, values, direction, wall } = choice;
  const entries = useMemo(() => clueTools(view).map(key => {
    const icon = api.markIcon(key, spec.genre, board);
    return { key, icon: icon && diagram(icon), name: toolName(api, board, key, en) };
  }), [view, spec, api, board, en]);
  const numeric = api.numberInput(tool);
  const range = numberRange(view, tool);
  const series = numeric?.format === 'series' || tool === 'lengths';
  const arrow = numeric?.format === 'direction' || tool === 'arrow-unknown' || tool === 'sight-question' || tool === 'lix-clue';
  const colors = ['wall', 'inside', 'outer-wall'];
  const labels = valueLabels(view, tool, en);
  const field = locationOf(tool, spec);
  const note = {
    cells: spec.topology === 'paired-square' ? (en ? 'Cells on either board' : '左右の盤のマス') : en ? 'Cell' : 'マス',
    secondCells: en ? 'Right board' : '右の盤', borders: en ? 'Boundary' : '境界',
    vertexClues: en ? 'Vertex' : '頂点', outside: en ? 'Outside' : '盤外',
    edgeClues: en ? 'Edge' : '辺', triangleClues: en ? 'Triangle' : '三角形',
  }[field];
  return <>
    <div className={entries.length > 7 ? "kit-stamps" : "contents"}>
      {entries.map(({ key, icon, name }) =>
        <button key={key} type="button" className="btn-office" data-clue-tool={key}
          aria-label={name} title={name} aria-pressed={!erase && tool === key}
          onClick={() => setChoice(chooseClue(view, key))}>
          {icon && <img alt="" width="22" height="22" src={icon} />}{name}
        </button>)}
    </div>
    {entries.length > 7 && <strong className="kit-active-tool">{entries.find(v => v.key === tool)?.name}</strong>}
    <span className="kit-location">{note}</span>
    {arrow && colors.every(key => spec.tools.includes(key)) && <label>
      {en ? 'Wall' : '壁の色'}
      <select className="input-office" value={wall} onChange={e => setChoice({ ...choice, wall: e.target.value })}>
        {colors.map((c, i) => <option key={c} value={c}>
          {(en ? ['Gray', 'White', 'Black'] : ['灰色', '白', '黒'])[i]}</option>)}
      </select>
    </label>}
    {arrow && <label>{en ? 'Direction' : '向き'}
      <select className="input-office" value={direction} onChange={e => setChoice({ ...choice, direction: e.target.value })}>
        {Object.entries(directions(view)).map(([k, dir]) =>
          <option key={k} value={k}>{dir.glyph} {!en ? dir.name : spec.genre === 'rgb-loop' && k === 'up'
            ? 'up-left' : spec.genre === 'rgb-loop' && k === 'down' ? 'down-right' : k}</option>)}
      </select>
    </label>}
    {tool === 'outside-mirror-pair' ? <>
      <label>{labels[0]}
        <select className="input-office" value={values[0]} aria-label={labels[0]}
          onChange={e => setChoice({ ...choice, values: [e.target.value, values[1]] })}>
          {mirrorLetters.map(code => <option key={code} value={code}>{code.replace(/^2/, '②')}</option>)}
        </select>
      </label>
      <label>{labels[1]}
        <input className="input-office w-20" type="number" min={0} max={288} placeholder="?"
          inputMode="numeric" aria-label={labels[1]} value={values[1]} onFocus={e => e.currentTarget.select()}
          onChange={e => setChoice({ ...choice, values: [values[0], e.target.value] })} />
      </label>
      <small>{en ? '0–288 or leave blank for ?' : '0–288、空欄で？'}</small>
    </> : labels.map((label, i) => <label key={i}>{label}
      {tool === 'lix-clue'
        ? <select className="input-office" value={values[i]} onChange={e => setChoice({ ...choice, values: [e.target.value] })}>
          {lixTypes.map(type => <option key={type} value={type}>{type}</option>)}
        </select>
        : <input className="input-office" type={range ? 'number' : 'text'}
          min={range?.[0]} max={range?.[1]} value={values[i]} aria-label={label} maxLength={series ? 120 : 6}
          placeholder={series && !numeric?.slots ? '1, 2' : '?'}
          inputMode={range || tool === 'fraction' || tool === 'compass' || tool.startsWith('uto-') ? 'numeric' : 'text'}
          style={{ width: (series && !numeric?.slots ? 128 : range ? 76 : 48) }}
          onFocus={e => e.currentTarget.select()} onChange={e => {
            const copy = values.slice();
            copy[i] = e.target.value;
            setChoice({ ...choice, values: copy });
          }} />}
    </label>)}
    {range && <small>{range.join('–')}</small>}
    {tool === 'edge-area-total' && view.spec.genre === 'topo' &&
      <small>{en ? 'Enter 2 to show 2.5' : '2を入れると2.5と表示'}</small>}
    {series && !numeric?.slots && <small>{en ? 'Comma-separated' : 'カンマ区切り'} {numeric?.symbols?.join(' ')}</small>}
  </>;
}

function Answers({ inputs, view, layout }: Props & { layout: InputView['answer']['layers'][number] }) {
  const { english, answer, erase, setAnswer, setErase } = inputs;
  const options = answerChoices(view, english, layout);
  const min = Math.min(...options.map(([n]) => n));
  const { layer } = layout;
  const selected = layer === inputs.layer;
  const swatch = (number: number) => layout.targets.pairs ? moveColor(layout.lineMode, number) :
    layout.lineMode === 'color' && number ? number === 1 ? 'red' : 'blue' : undefined;
  const pairedCells = view.spec.layers.includes('shade') && view.spec.layers.includes('value');
  const segments = !!view.mapping.mesh || view.spec.vertexSegments || view.spec.topology === 'pairs' && layer === 'line';
  const count = segments && view.source.showAnswerLayer
    ? layout.values.filter(n => n === 0).length : 0;
  const tools = <>
    {options.map(([number, name]) =>
      <button type="button" key={number} className="btn-office" data-answer-tool={number}
        aria-pressed={selected && !erase && answer === number} onClick={() => setAnswer(number, layer)}>
        {layout.lineMode === 'branches' && number > 0 &&
          <span aria-hidden="true" className="kit-branch" style={{ background: branches[number - 1].ink }} />}
        {swatch(number) && <span aria-hidden="true" className={'kit-' + swatch(number) + '-line'} />}
        {pairedCells && !number && <span aria-hidden="true">{layer === 'shade' ? '● ' : '× '}</span>}{name}
        {!number && count > 0 && <small data-excluded-count={count}
          aria-label={english ? count + ' excluded connections' : count + '組を除外'}> {count}</small>}
      </button>)}
    {layout.max > 9 && !layout.choices && <label>{english ? 'Number' : '数字'}
      <input type="number" className="input-office w-20" inputMode="numeric" min={min} max={layout.max}
        value={!selected || erase || Number.isNaN(answer) ? '' : answer}
        onChange={e => setAnswer(e.target.valueAsNumber, layer)} />
      <small>{min}–{layout.max}</small>
    </label>}
  </>;
  if (view.answer.layers.length === 1) return tools;
  const name = layer === 'value' && view.spec.genre === 'fire-walk' ? (english ? 'Fire turns' : '火の曲がり方') :
    layer === 'value' && view.spec.genre === 'pencils' ? (english ? 'Tip' : '芯') :
    layer === 'line' && view.spec.genre === 'balloon-box' ? (english ? 'String' : 'ひも') :
    layer === 'line' && view.spec.topology === 'pairs' ? (english ? 'Segments' : '線分') :
    layer === 'line' && layout.sharedEdges ? (english ? 'Path' : '線') :
    layer === 'value' ? (english ? 'Numbers' : '数字') :
    pairedCells ? (english ? 'Shading' : '塗り') : layer === 'shade' ? (english ? 'Cells' : 'マス') :
    layer === 'border' ? (english ? 'Borders' : '境界') : (english ? 'Edges' : '辺');
  return <div className="kit-answer-group" role="group" aria-label={name} data-answer-layer={layer} data-shared-edge={layout.sharedEdges || undefined} data-active={selected}>
    <span className="kit-location">{name}</span>
    {tools}
    <button className="btn-office" type="button" data-input-erase={layer}
      aria-pressed={selected && erase} onClick={() => setErase(!selected || !erase, layer)}
      aria-label={english ? 'Erase ' + name.toLowerCase() : name + 'を消す'}>
      <Eraser size={15} />{english ? 'Erase' : '消す'}
    </button>
  </div>;
}

export function InputPalette() {
  const inputs = useInputs();
  if (!inputs) return null;
  const { view, problem, english: en, erase, preview, setErase, invalid } = inputs;
  if (!view) return <span role="alert">{en ? 'Cannot read this board.' : '盤面を読み取れません。'}</span>;
  const settings = view.source.puzzle.problem.ruleParameters!.inputs!;
  return <div className="kit-palette" data-tools={problem ? 'problem' : 'answer'}
    onKeyDown={e => { if (!e.ctrlKey && !e.metaKey) e.stopPropagation(); }}>
    {view.spec.fields?.map(field => <InputFields key={JSON.stringify([field, settings.values[field], field === 'alphabet' && settings.values.wordBank])}
      field={field} inputs={inputs} view={view} />)}
    {!preview && <>
      {problem ? <Clues inputs={inputs} view={view} /> : view.answer.layers.map(layout =>
        <Answers key={layout.layer} inputs={inputs} view={view} layout={layout} />)}
      {(problem || view.answer.layers.length === 1) &&
        <button className="btn-office" type="button" aria-pressed={erase} data-input-erase=""
          onClick={() => setErase(!erase)}><Eraser size={15} />{en ? 'Erase' : '消す'}</button>}
      {invalid && <span role="alert">{en ? 'Check the value and position.' : '値と入力位置を確認してください。'}</span>}
    </>}
  </div>;
}
