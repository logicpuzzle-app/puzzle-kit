import { roomProgram, roomVariants } from './room-relations';

export function nestedRooms() {
  const pack = roomVariants();
  const [rooms] = pack.records;
  const source = roomProgram('lits::Lits::Norino');
  const other = { ...source, id: 'other-rooms', name: 'Other', solver: { ...source.solver, genre: 'other-rooms' } };
  const link = { id: 'rv-rooms', name: 'Rooms', target: rooms.id, examples: [1] };
  const children = pack.variantTrees[0].nodes.map(n => ({ ...n, parentId: link.id }));
  return {
    ...pack, records: [rooms, other], examples: pack.examples + 1,
    variantTrees: [...pack.variantTrees, { root: other.id, nodes: [link, ...children] }],
  };
}
