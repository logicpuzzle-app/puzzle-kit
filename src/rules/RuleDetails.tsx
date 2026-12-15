import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Pencil, Play } from 'lucide-react';
import type { RuleElement, RuleLanguage } from '../lib/rule-kit';
import { hasRuleExample } from '../rule-kit/session';
import type { RuleRow } from './database';
import { RuleChangeSummary } from './RuleChanges';
import type { BoardMode } from './RuleWorkspace';

interface DetailProps {
  row: RuleRow;
  title: string;
  engine: string | null;
  lang: RuleLanguage;
  onOpen: (mode: BoardMode, example?: boolean) => void;
}

function elementName({ value }: RuleElement) {
  if (typeof value === 'string') return value;
  const { type, ...params } = value;
  return [type, ...Object.entries(params).map(([key, val]) => `${key}=${val}`)].join(' · ');
}

function EngineLink({ url, children }: { url: string; children: ReactNode }) {
  return <a className="rule-external" href={url} target="_blank" rel="noopener noreferrer">
    {children}<ExternalLink size={13} aria-hidden />
  </a>;
}

export function RuleDetails({ row, title, engine, lang, onOpen }: DetailProps) {
  const { t } = useTranslation();
  const { doc, binding } = row;
  const record = doc?.record;
  const schema = binding?.schema;
  const example = schema && hasRuleExample(schema.pid);
  const [active, setActive] = useState<{ key: string; refs: string[] } | null>(null);
  const engineId = engine && doc?.id ? encodeURIComponent(doc.id) : null;
  const related = (refs: string[]) => !!active && refs.some(ref => active.refs.includes(ref));
  const toggle = (key: string, refs: string[]) => setActive(active?.key === key ? null : { key, refs });

  function lines(source: string, text: string[], refs: string[][] = []) {
    return <ol className="rule-lines" lang={lang}>
      {text.map((sentence, i) => {
        const key = source + i;
        const targets = refs[i];
        return <li key={key} className={/^\s*[0-9０-９]+[:：.．、]/.test(sentence) ? 'is-numbered' : ''}>
          {targets?.length
            ? <button type="button" aria-pressed={active?.key === key}
                className={related(targets) ? 'is-linked' : ''} data-refs={targets.join(' ')}
                onClick={() => toggle(key, targets)}>{sentence}</button>
            : <span>{sentence}</span>}
        </li>;
      })}
    </ol>;
  }

  return <article className="rule-detail" aria-labelledby="rule-heading">
    <div className="rule-heading-row">
      <div className="min-w-0">
        <h2 id="rule-heading">{title}</h2>
        <div className="rule-meta">
          {doc?.recordId || (!doc && row.key) ? <code>{row.key}</code> : null}
          {row.id && <code>puzzle-engine / {row.id}</code>}
          {schema && <code>Puzzle Kit / {schema.pid}</code>}
        </div>
      </div>
      {binding && <div className="rule-buttons">
        <button type="button" className="btn-office-primary" onClick={() => onOpen('edit')}>
          <Pencil size={15} aria-hidden />{t('ruleDb.edit')}
        </button>
        <button type="button" className="btn-office" onClick={() => onOpen('play')}>
          <Play size={15} aria-hidden />{t('ruleDb.play')}
        </button>
        {example && <button type="button" className="btn-office" onClick={() => onOpen('play', true)}>
          {t('ruleDb.example')}
        </button>}
      </div>}
    </div>
    <RuleChangeSummary changes={row.changes} />
    {active && <div className="rule-selection">
      <span>{doc?.elements.filter(e => active.refs.includes(e.ref)).map(elementName).join(' / ')}</span>
      <button type="button" onClick={() => setActive(null)}>{t('ruleDb.detail')}</button>
    </div>}
    <div className={doc && (schema || doc.id) ? 'rule-detail-columns' : 'rule-detail-single'}>
      {doc && <div>
        {record && <section className="rule-section" data-source="record">
          <h3>{t('ruleDb.original')}</h3>
          {record[lang] ? lines('db', record[lang].split(/\r?\n/), record.refs[lang])
            : <p className="rule-note">{t('ruleDb.noTranslation')}</p>}
        </section>}
        {doc.source !== 'database' && <section className="rule-section" data-source="engine">
          <h3>{t(doc.source === 'elements' ? 'ruleDb.generated' : 'ruleDb.implementation')}</h3>
          {lines('doc', doc[lang], doc.itemRefs)}
          {lang === 'ja' && doc.variants.map((v, i) => <p key={i}><strong>{v.name}</strong> {v.description}</p>)}
        </section>}
        {record && <details className="rule-provenance">
          <summary>{t('ruleDb.dbInfo')}</summary>
          <p>puzsq-rules · {record.schemaVersion} · {new Date(record.fetchedAt).toLocaleString(lang)}</p>
          <code>SHA-256 {record.corpusHash}</code>
        </details>}
      </div>}
      <div>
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
                <span>{modes.map(m => t('inputMode.' + m, m)).join(' / ')}</span>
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
          <h3>{t('ruleDb.engine')}</h3>
          <dl className="rule-targets">
            <dt>{t('ruleDb.editor')}</dt><dd>{doc.editor?.tools.join(', ') || '—'}</dd>
            <dt>{t('ruleDb.player')}</dt><dd>{doc.player?.layers.join(', ')}</dd>
            <dt>{t('ruleDb.analyzer')}</dt><dd>kgen / {doc.solver.genre}</dd>
          </dl>
          {engine && engineId && <div className="rule-buttons">
            <EngineLink url={`${engine}/edit/${engineId}`}>{t('ruleDb.edit')}</EngineLink>
            <EngineLink url={`${engine}/play?g=${engineId}&n=1`}>{t('ruleDb.play')}</EngineLink>
            <EngineLink url={`${engine}/rules?g=${engineId}`}>{t('ruleDb.analyze')}</EngineLink>
          </div>}
          {!binding && <p className="rule-note">{t('ruleDb.noKit')}</p>}
        </section>}
        {doc?.source === 'database' && !binding && <p className="rule-note">{t('ruleDb.text')} · {t('ruleDb.noKit')}</p>}
      </div>
    </div>
  </article>;
}
