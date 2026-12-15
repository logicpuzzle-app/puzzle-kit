type RuleIdentity = { key: string; id: string | null };

/** Database entries can share the custom implementation. Only the record key
 * names such a set. A standalone custom document may itself have key "custom". */
export function ruleKeys({ key, id }: RuleIdentity) {
  return id && id !== 'custom' && id !== key ? [key, id] : [key];
}

export function refersToRule(row: RuleIdentity, ref: string | undefined | null) {
  return !!ref && ruleKeys(row).includes(ref);
}
