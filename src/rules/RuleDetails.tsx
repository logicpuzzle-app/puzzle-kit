import { installedLabels } from './shared/labels';
import { answerControls, clueLabel, clueMeaning } from '../rule-kit/answerControls';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Pencil, Play, SlidersHorizontal } from 'lucide-react';
import type { ProgramStart } from './ProgramWorkspace';
import { constraintLabel, scopeOf, type RuleElement, type RuleLanguage } from '../lib/rule-kit';
import { tileLabels } from '../constraints/helpers/answerTiles';
import { sameElement } from '../rule-kit/catalog';
import { hasRuleExample } from '../rule-kit/session';
import { numberedExamples, type RuleRow } from './database';
import type { LineComparison } from './sourceComparisons';
import { CollectionExample, ExampleGroup, type OpenExample } from './CollectionExample';
import { RuleChangeSummary } from './RuleChanges';
import type { BoardMode } from './RuleWorkspace';

interface DetailProps {
  catalogVisible: boolean;
  row: RuleRow;
  comparisons?: LineComparison[];
  compare: (key: string, language: RuleLanguage, line: number) => void;
  citation?: { name: string; language: RuleLanguage; line: number; back: () => void };
  title: string;
  branches?: ReactNode;
  engine: string | null;
  lang: RuleLanguage;
  onOpen: (mode: BoardMode, example?: boolean) => void;
  onProgram: (start: ProgramStart) => void;
  onExample: OpenExample;
}

function elementName({ value }: RuleElement) {
  if (typeof value === 'string') return value;
  const { type, ...params } = value;
  return [type, ...Object.entries(params).map(([key, val]) => `${key}=${val}`)].join(' · ');
}

function SourceMatches({ lines, compare }: { lines: LineComparison[]; compare: DetailProps['compare'] }) {
  const { t } = useTranslation();
  return <section className="rule-section rule-comparisons">
    <h3>{t('ruleDb.comparison.heading')}</h3>
    <p className="rule-note">{t('ruleDb.comparison.note')}</p>
    {lines.map(({ language, line, text, groups }) =>
      <details key={language + line}>
        <summary>
          <span>{t('ruleDb.comparison.line', { lang: language.toUpperCase(), line })}</span>
          <span lang={language}>{text}</span>
          {groups.length > 1 && <strong>{t('ruleDb.comparison.different')}</strong>}
        </summary>
        {groups.map(({ members, sources }, i) => <div key={i}>
          {members.map(member => <p key={member.ref}>
            <span>{t('ruleDb.' + member.group)}</span> <code>{elementName(member)}</code>
          </p>)}
          {sources.map(source => <button type="button" key={source.key + '/' + source.line}
            onClick={() => compare(source.key, language, source.line)}>
            {source.name} <code>{source.key}</code> {t('ruleDb.comparison.line', {
              lang: language.toUpperCase(), line: source.line,
            })}
          </button>)}
        </div>)}
      </details>)}
  </section>;
}

function EngineLink({ url, children }: { url: string; children: ReactNode }) {
  return <a className="rule-external" href={url} target="_blank" rel="noopener noreferrer">
    {children}<ExternalLink size={13} aria-hidden />
  </a>;
}

export function RuleDetails({ row, comparisons, compare, citation, branches, title, engine, lang, onOpen, onProgram, onExample, catalogVisible }: DetailProps) {
  const [number, setNumber] = useState(1);
  const { t } = useTranslation();
  const { doc, binding, program } = row;
  const set = program && { name: title, constraints: program.constraints };
  const cs = doc?.solver?.constraints ?? [];
  const names = installedLabels(program, lang === 'en');
  const choices = row.board ? answerControls(row.board).choices : [];
  const memberLabels = cs.map(constraintLabel);
  const memberRefs = cs.map((c, i) => {
    const ref = '/constraints/' + i;
    const element = doc?.elements.find(e =>
      (c.type === 'tool' && e.group === 'tools' && e.value === c.tool) ||
      (c.type === 'action' && e.group === 'actions' && e.value === c.action) ||
      (c.type === 'rule' && e.group === 'rules' && sameElement(e.value, c.rule)));
    return element ? [ref, element.ref] : [ref];
  });
  const record = doc?.record;
  const recordLang = citation?.language ?? lang;
  const schema = binding?.schema;
  const example = schema ? hasRuleExample(schema.pid) : !!row.board?.sample;
  const canVerify = !!globalThis.crypto?.subtle;
  const numbered = numberedExamples(row, canVerify) > 0;
  const needsVerification = !canVerify && row.board?.ring && program?.collection?.examplesFile && program.examples.base > 0;
  const [active, setActive] = useState<{ key: string; refs: string[]; focus?: string[] } | null>(() => {
    if (!citation) return null;
    const index = citation.line - 1;
    const refs = record?.refs[recordLang]?.[index];
    return refs?.length ? { key: 'db' + index, refs, focus: refs } : null;
  });
  const collection = program?.collection;
  const fileOnly = !engine && !program && !!doc?.solver;
  const engineId = !collection && engine && doc?.id && doc.id !== 'custom' ? encodeURIComponent(doc.id) : null;
  const related = (refs: string[]) => !!active && refs.some(ref => active.refs.includes(ref));
  // Several tools may share one rule while referring to different sentences.
  // Keep the full selection in the program and use the precise mapping for text and tools.
  const focused = (refs: string[], primary = refs) => {
    const focus = active?.focus;
    return focus ? primary.some(ref => focus.includes(ref)) : related(refs);
  };
  const toggle = (key: string, refs: string[], focus?: string[]) =>
    setActive(active?.key === key ? null : { key, refs, focus });

  // An element and its constraint can describe the same selected rule.
  // Keep both references for highlighting, and show its label only once.
  const selectedMembers = active ? memberLabels.filter((_, i) => active.refs.includes('/constraints/' + i)) : [];
  const selectedElements = active ? doc?.elements.filter(e => active.refs.includes(e.ref) &&
    !memberRefs.some(([member, element]) => element === e.ref && active.refs.includes(member))) : [];

  function lines(source: string, text: string[], refs: string[][] = []) {
    return <ol className="rule-lines" lang={source === 'db' ? recordLang : lang}>
      {text.map((sentence, i) => {
        const key = source + i;
        const targets = refs[i];
        return <li key={key} className={/^\s*[0-9０-９]+[:：.．、]/.test(sentence) ? 'is-numbered' : ''}>
          {targets?.length
            ? <button type="button" aria-pressed={active?.key === key}
                className={focused(targets) ? 'is-linked' : ''} data-refs={targets.join(' ')}
                onClick={() => toggle(key, targets, targets)}>{sentence}</button>
            : <span>{sentence}</span>}
        </li>;
      })}
    </ol>;
  }

  return <ExampleGroup><article className="rule-detail" aria-labelledby="rule-heading">
    {citation && <div className="rule-selection">
      <button type="button" onClick={citation.back}>{t('ruleDb.comparison.back', { name: citation.name })}</button>
      <span>{t('ruleDb.comparison.line', { lang: recordLang.toUpperCase(), line: citation.line })}</span>
    </div>}
    <div className="rule-heading-row">
      <div className="min-w-0">
        <h2 id="rule-heading">{title}</h2>
        <div className="rule-meta">
          {doc?.recordId || (!doc && row.key) ? <code>{row.key}</code> : null}
          {collection && <><code>Tapa Variants / #{collection.no}</code>
            <span>{t('ruleDb.category.' + collection.category)} · {collection.author}</span></>}
          {row.id && !collection && (doc || row.id !== schema?.pid) &&
            <code>{!doc || fileOnly ? row.id : `puzzle-engine / ${row.id}`}</code>}
          {schema && <code>Puzzle Kit / {schema.pid}</code>}
        </div>
      </div>
      {set && program ? <div className="rule-buttons">
        <button type="button" className="btn-office-primary"
          onClick={() => onProgram({ set, mode: 'problem' })}>
          <Pencil size={15} aria-hidden />{t('ruleDb.createSet')}
        </button>
        <button type="button" className="btn-office" onClick={() => onProgram({ set, mode: 'answer' })}>
          <Play size={15} aria-hidden />{t('ruleDb.playSet')}
        </button>
        {program.examples.base > 0 && <button type="button" className="btn-office"
          onClick={() => onProgram({ set, mode: 'answer', example: 1 })}>
          {t('ruleDb.examples', { count: program.examples.base + program.examples.variants })}
        </button>}
        <button type="button" className="btn-office"
          onClick={() => onProgram({ set, mode: 'problem', customize: true })}>
          <SlidersHorizontal size={15} aria-hidden />{t('ruleDb.customize')}
        </button>
      </div> : null}
    </div>
    {(binding || row.board) && <div className="rule-builtin">
      <span>{t(row.board ? 'ruleDb.direct' : 'ruleDb.builtin')}</span>
      <div className="rule-buttons">
        <button type="button" className="btn-office-primary" onClick={() => onOpen('edit')}>
          <Pencil size={15} aria-hidden />{t('ruleDb.edit')}
        </button>
        <button type="button" className="btn-office" onClick={() => onOpen('play')}>
          <Play size={15} aria-hidden />{t('ruleDb.play')}
        </button>
        {(numbered || needsVerification) && program &&
          <CollectionExample program={program} number={number} select={setNumber} open={onExample} catalogVisible={catalogVisible} />}
        {example && !numbered && <button type="button" className="btn-office" onClick={() => onOpen('play', true)}>
          {t('ruleDb.example')}
        </button>}
      </div>
    </div>}
    {!binding && !program && doc && <div className="rule-builtin">
      <span>{t('ruleDb.manualOnly')}</span>
      <div className="rule-buttons">
        <button className="btn-office-primary" onClick={() => onOpen('edit')}>
          <Pencil size={15} aria-hidden />{t('ruleDb.manualEdit')}
        </button>
        <button className="btn-office" onClick={() => onOpen('play')}>
          <Play size={15} aria-hidden />{t('ruleDb.manualPlay')}
        </button>
      </div>
    </div>}
    {branches}
    <RuleChangeSummary row={row} />
    {active && <div className="rule-selection">
      <span>{[...new Set([...selectedElements?.map(elementName) ?? [], ...selectedMembers])].join(' / ')}</span>
      <button type="button" onClick={() => setActive(null)}>{t('ruleDb.detail')}</button>
    </div>}
    <div className={doc && (schema || doc.id) ? 'rule-detail-columns' : 'rule-detail-single'}>
      {doc && <div>
        {record && <section className="rule-section" data-source="record">
          <h3>{t('ruleDb.original')}</h3>
          {record[recordLang] ? lines('db', record[recordLang].split(/\r?\n/), record.refs[recordLang])
            : <p className="rule-note">{t('ruleDb.noTranslation')}</p>}
        </section>}
        {comparisons && <SourceMatches lines={comparisons} compare={compare} />}
        {doc.source !== 'database' && <section className="rule-section" data-source="engine">
          <h3>{t(doc.source === 'elements' ? 'ruleDb.generated' : 'ruleDb.implementation')}</h3>
          {lines('doc', doc[lang], doc[lang].map((_, i) =>
            [...doc.itemRefs[i] ?? [], ...doc.constraintRefs?.[lang]?.[i] ?? []]))}
          {lang === 'ja' && doc.variants.map((v, i) => <p key={i}><strong>{v.name}</strong> {v.description}</p>)}
        </section>}
        {record && <details className="rule-provenance">
          <summary>{t('ruleDb.dbInfo')}</summary>
          <p>puzsq-rules · {record.schemaVersion} · {new Date(record.fetchedAt).toLocaleString(lang)}</p>
          <code>SHA-256 {record.corpusHash}</code>
        </details>}
      </div>}
      <div>
        {!!cs.length && <section className="rule-section" data-source="program">
          <h3>{t('ruleDb.members', { count: cs.length })}</h3>
          {cs.map((constraint, i) => {
            const ref = '/constraints/' + i;
            const linked = doc?.constraintRefs?.[lang]?.flatMap((refs, n) => refs.includes(ref) ? [n + 1] : []) ?? [];
            return <button key={ref} className={`rule-element${related(memberRefs[i]) ? ' is-linked' : ''}`}
              data-ref={ref} aria-pressed={active?.key === ref} onClick={() => toggle(ref, memberRefs[i])}>
              <span>{t('ruleDb.' + (constraint.type === 'action' ? 'actions' :
                constraint.type === 'output' ? 'layer' : scopeOf(constraint)))}</span>
              <code>{memberLabels[i]}</code>
              {!!linked.length && <span>{t('ruleDb.line', { numbers: linked.join(lang === 'ja' ? '・' : ', ') })}</span>}
            </button>;
          })}
          {program && <p className="rule-note">{t('ruleDb.exampleCount', program.examples)}</p>}
        </section>}
        {row.board && program && <section className="rule-section" data-source="kit">
          <h3>{t('ruleDb.kitRules')}</h3>
          {cs.map((constraint, i) => {
            // The board shape is an input in its own right. Link its editor
            // to the geometry and placement, keeping the solver set intact.
            if (constraint.type === 'rule' && constraint.rule.type === 'tapaBoard' && row.board?.ring === 'one-more-hint') {
              const refs = [...memberRefs[i], ...cs.flatMap((c, j) =>
                c.type === 'rule' && c.rule.type === 'placement' ? memberRefs[j] : [])];
              const key = 'kit' + i;
              return <button key={key} className={`rule-element${focused(refs) ? ' is-linked' : ''}`}
                data-tool="unused" aria-pressed={active?.key === key} onClick={() => toggle(key, refs)}>
                <span>{t('ruleDb.problem')}</span>
                <code>{t('ruleDb.tool.unused')}</code>
                <span>{memberLabels[i]}</span>
              </button>;
            }
            // A relation has an answer layer but no separate action member.
            const output = constraint.type === 'output' && !!row.board?.relation;
            if (constraint.type !== 'tool' && constraint.type !== 'action' && !output) return null;
            const tool = constraint.type === 'tool' ? constraint.tool : undefined;
            // One wall mark sets both fields. Show the palette once and
            // link it to the two actions and their shared annotation.
            const walls = constraint.type === 'action' && row.board?.valueReading;
            if (walls && constraint.action === 'cellValue') return null;
            const label = constraint.type === 'tool' ? names?.clue(constraint.tool) ?? t(clueLabel(constraint.tool, row.board), constraint.tool) :
              walls || constraint.type === 'output' ? (constraint.type === 'output' ? names?.answer(constraint.layer) : undefined) ??
                choices.map(choice => t(choice.label)).join(' / ') :
              choices.filter(choice => choice.action === constraint.action).map(choice => t(choice.label)).join(' / ');
            const key = 'kit' + i;
            const meaning = tool && clueMeaning(tool, row.board);
            const refs = walls ? cs.flatMap((c, j) =>
              c.type === 'action' || (c.type === 'rule' && c.rule.type === 'annotation' && c.rule.operator === walls)
                ? memberRefs[j] : []) : meaning ? [...memberRefs[i], ...cs.flatMap((c, j) =>
              c.type === 'rule' && c.rule.type === meaning.type && c.rule.operator === meaning.operator
                ? memberRefs[j] : [])] : memberRefs[i];
            const mapping = doc?.constraintRefs?.[lang];
            const direct = meaning && mapping?.some(line => line.includes(memberRefs[i][0])) &&
              mapping.some(line => !line.includes(memberRefs[i][0]) && line.some(ref => refs.includes(ref)));
            const primary = direct ? memberRefs[i] : undefined;
            return <button key={key} className={`rule-element${focused(refs, primary) ? ' is-linked' : ''}`}
              data-tool={tool} aria-pressed={active?.key === key} onClick={() => toggle(key, refs, primary)}>
              <span>{t(tool ? 'ruleDb.problem' : 'ruleDb.answer')}</span>
              <code>{label}</code>
              <span>{walls ? memberLabels.filter((_, j) => cs[j].type === 'action').join(' / ') : memberLabels[i]}</span>
            </button>;
          })}
          <h4>{t('ruleDb.validation')}<span>{t('ruleDb.partial')} / {t('ruleDb.submit')}</span></h4>
          <h4>{t('ruleDb.analyzer')}<span>{row.board.ring ? 'rule-tapa' : 'rule-engine'}</span></h4>
        </section>}
        {binding && schema && <section className="rule-section" data-source="kit">
          <h3>{t('ruleDb.kitRules')}</h3>
          {!!binding.tools.length && <details className="rule-tool-links">
            <summary>{t('ruleDb.toolLinks')} ({binding.tools.length})</summary>
            <dl>
              {binding.tools.map(({ tool, targets }) => <div key={tool} data-tool={tool}>
                <dt>{t('ruleDb.tool.' + tool, tool)}<code>{tool}</code></dt>
                <dd>{targets.length ? targets.map(id => {
                  const rule = schema.problem.find(r => r.id === id)!;
                  return <div key={id}>{t(rule.title, rule.title)}<code>{id}</code></div>;
                }) : <strong>{t('ruleDb.unbound')}</strong>}</dd>
              </div>)}
            </dl>
          </details>}
          {(['problem', 'answer', 'validation'] as const).map(scope => {
            const modes = scope === 'problem' ? schema.inputModes.edit : scope === 'answer' ? schema.inputModes.play : [];
            return <div key={scope} className="rule-scope">
              <h4>{t('ruleDb.' + scope)}
                <span>{modes.includes('intersection-0')
                  ? t('ruleDb.tool.vertex-side-count')
                  : modes.map(m => t(tileLabels.get(m) ?? 'inputMode.' + m, m)).join(' / ')}</span>
              </h4>
              <ul>
                {binding.constraints.filter(c => c.rule.scope === scope).map(({ rule, refs, missingChecks }) => {
                  const checks = rule.pzpr?.checklist;
                  const label = <>
                    <span>{t(rule.title, rule.title)}</span>
                    {rule.defaultOn === false && <small>{t('ruleDb.off')}</small>}
                    {!!missingChecks?.length && <small role="alert">{t('ruleDb.unavailable')}</small>}
                  </>;
                  return <li key={rule.id} data-constraint={rule.id}>
                    {refs.length ? <button type="button" data-refs={refs.join(' ')} className={related(refs) ? 'is-linked' : ''}
                      aria-pressed={active?.key === rule.id} onClick={() => toggle(rule.id, refs)}>{label}</button>
                    : <span>{label}</span>}
                    <details open={related(refs) || undefined}>
                      <summary>{t(rule.description, rule.description)}</summary>
                      <code>{rule.id}</code>
                      {checks?.length && <code>{checks.join(' · ')}</code>}
                    </details>
                  </li>;
                })}
              </ul>
            </div>;
          })}
          <div className="rule-scope">
            <h4>{t('ruleDb.analyzer')}<span>{binding.solver ?? t('ruleDb.noSolver')}</span></h4>
          </div>
        </section>}
        {!!doc?.elements.length && <section className="rule-section" data-source="elements">
          <h3>{t('ruleDb.links')}</h3>
          {doc.elements.map(e => (
            <button type="button" className={`rule-element${related([e.ref]) ? ' is-linked' : ''}`}
              key={e.ref} data-ref={e.ref} aria-pressed={active?.key === e.ref} onClick={() => toggle(e.ref, [e.ref])}>
              <span>{t('ruleDb.' + e.group)}</span>
              <code>{elementName(e)}{binding?.unmappedRefs.includes(e.ref) && <small>Kit · {t('ruleDb.unbound')}</small>}</code>
              <span>{t('ruleDb.line', { numbers: e.numbers.join(lang === 'ja' ? '・' : ', ') })}</span>
            </button>
          ))}
        </section>}
        {doc?.solver && <section className="rule-section" data-source="bindings">
          <h3>{collection ? 'Tapa Variants' : t(fileOnly ? 'ruleDb.fileDefinition' : 'ruleDb.engine')}</h3>
          <dl className="rule-targets">
            <dt>{t('ruleDb.editor')}</dt><dd>{doc.editor?.tools.join(', ') || '—'}</dd>
            <dt>{t('ruleDb.player')}</dt><dd>{doc.player?.layers.join(', ')}</dd>
            <dt>{t('ruleDb.analyzer')}</dt>
            <dd>{program ? t('ruleDb.bySet') : engine ? 'kgen / ' + doc.solver.genre :
              binding?.solver ?? t('ruleDb.noSolver')}</dd>
          </dl>
          {engine && doc?.id === 'custom' && doc.recordId && <div className="rule-buttons">
            <EngineLink url={`${engine}/rules?g=${encodeURIComponent(doc.recordId)}`}>{t('ruleDb.analyze')}</EngineLink>
          </div>}
          {engine && engineId && <div className="rule-buttons">
            <EngineLink url={`${engine}/edit/${engineId}`}>{t('ruleDb.edit')}</EngineLink>
            <EngineLink url={`${engine}/play?g=${engineId}&n=1`}>{t('ruleDb.play')}</EngineLink>
            <EngineLink url={`${engine}/rules?g=${engineId}`}>{t('ruleDb.analyze')}</EngineLink>
          </div>}
          {!binding && !program && <p className="rule-note">{t('ruleDb.noKit')}</p>}
        </section>}
        {doc?.source === 'database' && !binding && <p className="rule-note">{t('ruleDb.manualNote')}</p>}
      </div>
    </div>
  </article></ExampleGroup>;
}
