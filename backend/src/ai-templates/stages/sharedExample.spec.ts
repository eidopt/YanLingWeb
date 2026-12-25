import { exampleInstructions, exampleIssue, parseSharedExample } from './sharedExample';

describe('shared business example', () => {
  const ids = new Set(['catalog', 'booking', 'settings']);
  const example = {
    pageIds: ['catalog', 'booking'],
    name: '陶艺体验',
    price: '¥68',
    time: '6月8日 09:30',
    option: '单人',
    location: '南山店',
  };
  const brief = { sharedExample: example };
  const check = (...texts: string[]) =>
    exampleIssue(
      brief,
      'booking',
      texts.map((text) => ({ alias: 'core.text', props: { text } })),
    );

  it('keeps the example scoped to the specified pages', () => {
    expect(parseSharedExample(example, ids)).toEqual(example);
    expect(exampleInstructions(brief, 'booking').join('')).toContain('南山店');
    expect(exampleInstructions(brief, 'settings')).toEqual([]);
    expect(exampleIssue(brief, 'settings', [])).toBeUndefined();
    expect(parseSharedExample({ pageIds: [], name: '' }, ids)).toBeUndefined();
    expect(() => parseSharedExample({ ...example, pageIds: ['booking', 'invalid'] }, ids)).toThrow(
      '页面',
    );
    expect(() => parseSharedExample({ ...example, pageIds: ['booking', 'booking'] }, ids)).toThrow(
      '页面',
    );
  });

  it('requires a visible name outside the image and navigation', () => {
    expect(
      exampleIssue(brief, 'catalog', [
        { alias: 'core.image', props: { title: example.name } },
        { alias: 'core.navbar', props: { title: example.name } },
        { alias: 'core.text', props: { prompt: example.name } },
      ]),
    ).toContain('原名');
  });

  it('matches amounts and times across formats and recommendations', () => {
    expect(
      check('陶艺体验', '￥68.00', '06月08日', '9：30', '绘画 6月20日 12:30 ¥80'),
    ).toBeUndefined();
    expect(check('陶艺体验 68元', '倒计时 02:14:36')).toBeUndefined();
    expect(check('陶艺体验 ¥680')).toContain('单价');
    expect(check('陶艺体验 6月18日 09:30')).toContain('时间');
    expect(check('陶艺体验 6月8日 10:30')).toContain('时间');
  });
});
