import { describe, expect, it } from 'vitest';
import {
  cellText,
  decodeEntities,
  findJsonAfter,
  jsonDataSources,
  looseNumber,
  parseDate,
  parseScorePair,
  readAttr,
  sliceBalanced,
  strictNumber,
  stripTags,
} from '../../src/studentvue/html';

describe('text', () => {
  it('decodes named and numeric entities', () => {
    expect(decodeEntities('Fish &amp; Chips &lt;3 &#39;s &#x2014; &nbsp;x &bogus;')).toBe("Fish & Chips <3 's \u2014  x &bogus;");
  });

  it('strips tags and collapses whitespace', () => {
    expect(stripTags('<b>AP</b>\n  <i>Biology</i> &amp; Lab')).toBe('AP Biology & Lab');
  });

  it('reads attributes in either quote style', () => {
    expect(readAttr('<div data-guid="41001" class=\'gb x\'>', 'data-guid')).toBe('41001');
    expect(readAttr('<div data-guid="41001" class=\'gb x\'>', 'class')).toBe('gb x');
    expect(readAttr('<div title="a &amp; b">', 'title')).toBe('a & b');
    expect(readAttr('<div>', 'title')).toBeUndefined();
  });
});

describe('embedded JSON', () => {
  it('slices a balanced literal, ignoring braces inside strings', () => {
    const src = 'x = {"a":"}{","b":[1,{"c":"\\"}"}]} ; tail';
    expect(sliceBalanced(src, src.indexOf('{'))).toBe('{"a":"}{","b":[1,{"c":"\\"}"}]}');
    expect(sliceBalanced('{"open": 1', 0)).toBeUndefined();
  });

  it('finds the JSON after a marker, skipping occurrences that are not followed by JSON', () => {
    const html = 'var GBFocusData; /* comment GBFocusData */ PXP.GBFocusData = {"Schools":[{"SchoolID":1}]};';
    expect(findJsonAfter(html, 'GBFocusData')).toEqual({ Schools: [{ SchoolID: 1 }] });
    expect(findJsonAfter('nothing here', 'GBFocusData')).toBeUndefined();
  });

  it('yields every dataSource array in a script', () => {
    const script = `grid({ dataSource: [{"a":1}] }); other({ "dataSource" : [] , x: 1 })`;
    expect([...jsonDataSources(script)]).toEqual([[{ a: 1 }], []]);
  });
});

describe('numbers and scores', () => {
  it('reads loose and strict numbers', () => {
    expect(looseNumber('Grade: 93.5%')).toBe(93.5);
    expect(looseNumber('1,234.5')).toBe(1234.5);
    expect(looseNumber('none')).toBeUndefined();
    expect(strictNumber(' 18.5 ')).toBe(18.5);
    expect(strictNumber('95%')).toBe(95);
    expect(strictNumber('18/20')).toBeUndefined();
    expect(strictNumber(Number.NaN)).toBeUndefined();
  });

  it('parses score pairs in both StudentVUE formats', () => {
    expect(parseScorePair('18.00 / 20.0000')).toEqual({ earned: 18, possible: 20 });
    expect(parseScorePair('18 out of 20')).toEqual({ earned: 18, possible: 20 });
    expect(parseScorePair('Missing')).toBeUndefined();
  });

  it('reads grid cells that are text, HTML or JSON', () => {
    expect(cellText('<a href="#">Lab 1</a>')).toBe('Lab 1');
    expect(cellText('{"value":"Unit &amp; Test","link":"x"}')).toBe('Unit & Test');
    expect(cellText({ value: '<b>Quiz</b>' })).toBe('Quiz');
    expect(cellText(12)).toBe('12');
    expect(cellText('   ')).toBeUndefined();
  });
});

describe('parseDate', () => {
  it('understands every date format StudentVUE uses', () => {
    expect(parseDate('/Date(1700000000000)/')).toBe(1700000000000);
    expect(parseDate('3/14/2026')).toBe(new Date(2026, 2, 14).getTime());
    expect(parseDate('3/14/26')).toBe(new Date(2026, 2, 14).getTime());
    expect(parseDate('2026-03-14T00:00:00')).toBe(new Date(2026, 2, 14).getTime());
    expect(parseDate('')).toBeUndefined();
    expect(parseDate('soon')).toBeUndefined();
  });
});
