type RuleIdentity = { key: string; id: string | null };

/** Database entries can share the custom implementation. Only the record key
 * names such a set. A standalone custom document may itself have key "custom". */
export function ruleKeys({ key, id }: RuleIdentity) {
  return id && id !== 'custom' && id !== key ? [key, id] : [key];
}

export function refersToRule(row: RuleIdentity, ref: string | undefined | null) {
  return !!ref && ruleKeys(row).includes(ref);
}

/** A record key may also name the shared example collection of another
 * preset. Direct links and clicks always select the specific record first. */
export function selectRule<T extends RuleIdentity>(rows: readonly T[], ref: string) {
  return rows.find(row => row.key === ref) ?? rows.find(row => refersToRule(row, ref));
}
