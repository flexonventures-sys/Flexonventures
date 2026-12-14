import { blocksOf } from './Markdown';

describe('IV-AI reply Markdown', () => {
  it('reads headings, bold-only lines as headings, nested bullets and numbered lines; drops rules', () => {
    const md = ['## In the builder', '**Step 1 · Type**', '- Sport: Tennis', '  - Type: Doubles', '---', '1. Publish'].join('\n');
    expect(blocksOf(md)).toEqual([
      { kind: 'h', text: 'In the builder' },
      { kind: 'h', text: 'Step 1 · Type' },
      { kind: 'li', text: 'Sport: Tennis', depth: 0 },
      { kind: 'li', text: 'Type: Doubles', depth: 1 },
      { kind: 'ol', text: 'Publish', n: '1' },
    ]);
  });

  it('reads the guide\'s plain section lines as headings', () => {
    expect(blocksOf(['Step 6 · Review', 'What the builder can’t do', 'Before you publish:', 'Step 1 is to pick the sport.'].join('\n')).map((b) => b.kind)).toEqual(['h', 'h', 'h', 'p']);
  });

  it('turns a table into one line a row', () => {
    const md = ['| Label | Value |', '|---|---|', '| Name | Men\'s singles |', '| Fee | ₹1,500 |', '', '| Category | Max | Fee |', '|:--|--:|--|', '| Open | 32 | ₹1,500 |'].join('\n');
    expect(blocksOf(md).map((b) => b.text)).toEqual(["Name: Men's singles", 'Fee: ₹1,500', 'Category: Open · Max: 32 · Fee: ₹1,500']);
  });
});
