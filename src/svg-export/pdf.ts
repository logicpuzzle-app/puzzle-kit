import { ExportError } from './errors';
import fontkit from '@pdf-lib/fontkit';
import { cmyk, drawEllipse, PDFDocument, PDFHexString, PDFName, type PDFFont, type PDFRef } from 'pdf-lib';
import { fonts } from './settings';
import { groupItems, paintOrder, type Drawing, type Item, type ItemGroup } from './drawing';

const num = (n: number) => Number(n.toFixed(5));
type Resources = {
  Font?: Record<string, PDFRef>;
  ExtGState?: Record<string, PDFRef>;
  XObject?: Record<string, PDFRef>;
  Properties?: Record<string, PDFRef>;
};
type Typeface = { font: PDFFont; supported: Set<number> };

function operators(item: Item, height: number, types: Map<string, Typeface>) {
  const color = '0 0 0 ' + num(item.k / 100);
  if (item.type === 'circle') {
    return drawEllipse({
      x: item.x,
      y: height - item.y,
      xScale: item.radius,
      yScale: item.radius,
      color: item.transparent ? undefined : cmyk(0, 0, 0, item.k / 100),
      borderColor: item.outline ? cmyk(0, 0, 0, 1) : undefined,
      borderWidth: item.outline,
    }).join(' ');
  }
  if (item.type === 'fill') {
    return [
      color,
      'k',
      num(item.x),
      num(height - item.y - item.side),
      num(item.side),
      num(item.side),
      're f',
    ].join(' ');
  }
  if (item.type === 'text') {
    const { font, supported } = types.get(item.font)!;
    for (const c of item.text) {
      if (!supported.has(c.codePointAt(0)!))
        throw new ExportError('print.error.glyph', { font: item.font, char: c });
    }
    const offset = item.anchor === 'middle' ? 0.5 : item.anchor === 'end' ? 1 : 0;
    const width = font.widthOfTextAtSize(item.text, item.size) + (item.spacing ?? 0) * (item.text.length - 1);
    const scaleX = item.scaleX ?? 1;
    const x = item.x - offset * width * scaleX;
    // PDF text rendering mode 2 fills and strokes the same editable glyph.
    // Scope both the rendering mode and character spacing to this run.
    return [
      'q',
      ...(item.outline ? [color, 'K', num(item.outline), 'w 1 j'] : []),
      'BT /' + item.font,
      num(item.size),
      'Tf',
      ...(scaleX !== 1 ? [num(scaleX * 100), 'Tz'] : []),
      ...(item.outline ? ['2 Tr'] : []),
      ...(item.spacing ? [num(item.spacing), 'Tc'] : []),
      color,
      'k 1 0 0 1',
      num(x),
      num(height - item.y),
      'Tm',
      font.encodeText(item.text).toString(),
      'Tj ET Q',
    ].join(' ');
  }
  const commands = [
    'q',
    color,
    item.filled ? 'k' : 'K',
    num(item.width),
    'w',
    ...(item.roundCap ? ['1 J'] : []),
    item.join === 'miter' ? '0 j' : '1 j',
  ];
  if (item.opacity !== undefined && item.opacity !== 100) commands.push('/Opacity gs');
  if (item.dash) {
    const [length, gap, offset] = item.dash.map(num);
    commands.push('[' + length + ' ' + gap + ']', offset, 'd');
  }
  item.points.forEach(([x, y], i) =>
    commands.push(num(x), num(height - y), i && !item.moves?.has(i) ? 'l' : 'm'),
  );
  commands.push(item.filled ? 'h f Q' : item.closed ? 'h S Q' : 'S Q');
  return commands.join(' ');
}

async function loadFont(file: string) {
  const response = await fetch(file);
  if (!response.ok) throw new ExportError('print.error.font');
  return new Uint8Array(await response.arrayBuffer());
}

// Skip chains of identical clips, keeping the outer name (e.g. row when
// there is only r0). The problem and solution forms themselves stay intact.
function groupContents(node: ItemGroup): ItemGroup {
  while (!node.items.length && node.groups.size === 1) node = node.groups.values().next().value!;
  return node;
}

// Illustrator imports each Form XObject's bounding box as a clipping path.
// Page-level marked content keeps the PDF layers without creating any forms.
// Never add a hidden solution stream or its glyphs to a problem-only file.
export async function makePdf(
  drawing: Drawing,
  getFont = loadFont,
  layerNames = { problem: '問題', solution: '解答' },
) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const ctx = doc.context;
  const page = doc.addPage([drawing.width, drawing.height]);
  const types = new Map<string, Typeface>();
  const resources: Resources = {};
  const layers: Record<string, PDFRef> = {};
  const content: string[] = [];
  const states: Record<string, PDFRef> = {};
  const flat = drawing.pdfGrouping === 'none';
  for (const { name, items } of paintOrder(drawing)) {
    const group = ctx.register(ctx.obj({ Type: 'OCG', Name: PDFHexString.fromText(layerNames[name]) }));
    layers[name] = group;
    for (const item of items) {
      if (item.type === 'text') {
        if (!types.has(item.font)) {
          const bytes = await getFont(fonts[item.font].file);
          // Different puzzles may be placed together in the same publication.
          const tag = Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) =>
            String.fromCharCode(65 + (n % 26)),
          ).join('');
          const font = await doc.embedFont(bytes, { subset: true, customName: tag + '+' + item.font });
          types.set(item.font, { font, supported: new Set(font.getCharacterSet()) });
        }
      }
      if (item.type === 'path' && item.opacity !== undefined && item.opacity !== 100 && !states.Opacity) {
        states.Opacity = ctx.register(ctx.obj({ Type: 'ExtGState', CA: item.opacity / 100 }));
      }
    }
    // Traverse the same tree in all modes so paint order is identical.
    function emit(node: ItemGroup, scope: Resources, commands: string[]) {
      for (const [key, group] of node.groups) {
        const child = groupContents(group);
        // A single object can be edited directly inside its parent.
        if (drawing.pdfGrouping === 'nested' && child.groups.size + child.items.length > 1) {
          (scope.XObject ??= {})[key] = form(key, child);
          commands.push('q /' + key + ' Do Q');
        } else {
          emit(child, scope, commands);
        }
      }
      for (const item of node.items) {
        if (item.type === 'text') (scope.Font ??= {})[item.font] = types.get(item.font)!.font.ref;
        if (item.type === 'path' && item.opacity !== undefined && item.opacity !== 100)
          scope.ExtGState = states;
        commands.push(operators(item, drawing.height, types));
      }
    }
    function form(key: string, node: ItemGroup, oc?: PDFRef): PDFRef {
      const scope: Resources = {};
      const commands: string[] = [];
      emit(node, scope, commands);
      return ctx.register(
        ctx.flateStream(commands.join('\n'), {
          Type: 'XObject',
          Subtype: 'Form',
          FormType: 1,
          Name: key,
          BBox: [0, 0, drawing.width, drawing.height],
          OC: oc,
          Resources: scope,
        }),
      );
    }
    const tree = groupContents(groupItems(items));
    if (flat) {
      resources.Properties = layers;
      content.push('/OC /' + name + ' BDC', 'q');
      emit(tree, resources, content);
      content.push('Q', 'EMC');
    } else {
      (resources.XObject ??= {})[name] = form(name, tree, group);
      content.push('q /' + name + ' Do Q');
    }
  }
  const groups = drawing.layers.map(({ name }) => layers[name]).reverse();
  doc.catalog.set(
    PDFName.of('OCProperties'),
    ctx.obj({ OCGs: groups, D: { Order: groups, BaseState: 'ON', ON: groups } }),
  );
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOC'));
  page.node.set(PDFName.of('Resources'), ctx.obj(resources));
  page.node.set(PDFName.of('Contents'), ctx.register(ctx.flateStream(content.join('\n'))));
  return doc.save({ useObjectStreams: false });
}
