import { summarize, type SummaryGrade } from './grade-summary';

const g = (
  type: SummaryGrade['type'],
  value: number,
  attempt = 1,
  weight = 1,
): SummaryGrade => ({ type, value, attempt, weight });

const regulation = (...grades: SummaryGrade[]) =>
  summarize('REGULATION', grades);

describe('summarize - REGULATION', () => {
  it('aprova com média exatamente 6,0', () => {
    expect(regulation(g('AV1', 5), g('AV2', 7))).toMatchObject({
      average: 6,
      finalGrade: 6,
      status: 'APPROVED',
    });
  });

  it('trunca em duas casas, sem arredondar', () => {
    expect(regulation(g('AV1', 5.99), g('AV2', 6))).toMatchObject({
      average: 5.99,
      status: 'RECOVERY',
    });
    expect(regulation(g('AV1', 8.23), g('AV2', 9.75)).average).toBe(8.99);
  });

  it('não sofre erro de ponto flutuante', () => {
    expect(regulation(g('AV1', 4.1), g('AV2', 8.2)).average).toBe(6.15);
  });

  it('R1 maior substitui a AV1; menor é ignorada', () => {
    expect(regulation(g('AV1', 4), g('R1', 8), g('AV2', 6)).average).toBe(7);
    expect(regulation(g('AV1', 6), g('R1', 3), g('AV2', 6)).average).toBe(6);
  });

  it('nota final é a maior entre a média e as RFs', () => {
    const result = regulation(
      g('AV1', 4),
      g('AV2', 4),
      g('RF', 7, 2),
      g('RF', 5, 1),
    );
    expect(result).toMatchObject({
      average: 4,
      finalGrade: 7,
      status: 'APPROVED',
      rf: [
        { attempt: 1, value: 5 },
        { attempt: 2, value: 7 },
      ],
    });
  });

  it('RF menor que a média mantém a média', () => {
    expect(regulation(g('AV1', 5), g('AV2', 5), g('RF', 2)).finalGrade).toBe(5);
  });

  it.each([[[]], [[g('AV1', 9)]], [[g('AV2', 9)]]])(
    'sem AV1 ou AV2 fica em andamento',
    (grades) => {
      expect(summarize('REGULATION', grades)).toMatchObject({
        average: null,
        finalGrade: null,
        status: 'IN_PROGRESS',
      });
    },
  );
});

describe('summarize - LEGACY', () => {
  it('média ponderada de todas as notas, sem situação', () => {
    expect(
      summarize('LEGACY', [g(null, 10, 1, 3), g(null, 5, 1, 1)]),
    ).toMatchObject({
      average: 8.75,
      finalGrade: null,
      status: null,
    });
  });

  it('trunca em duas casas', () => {
    expect(
      summarize('LEGACY', [g(null, 10), g(null, 10), g(null, 9)]).average,
    ).toBe(9.66);
  });

  it('sem notas ou com peso total zero não tem média', () => {
    expect(summarize('LEGACY', []).average).toBeNull();
    expect(summarize('LEGACY', [g(null, 9, 1, 0)]).average).toBeNull();
  });
});
