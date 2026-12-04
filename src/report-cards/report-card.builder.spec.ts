import {
  availableYears,
  buildTerms,
  ReportCardRow,
} from './report-card.builder';

const date = (value: string) => new Date(`${value}T00:00:00.000Z`);

function makeRow(
  overrides: {
    periodId?: string;
    periodName?: string;
    startDate?: string;
    subject?: string;
    teacher?: string | null;
    evaluationType?: 'BIMESTRAL' | 'TRIMESTRAL' | 'SEMESTRAL' | 'ANUAL';
    grades?: [string, number, number | null][];
    attendances?: boolean[];
  } = {},
): ReportCardRow {
  const o = {
    periodId: 'p1',
    periodName: '2026.1',
    startDate: '2026-02-01',
    subject: 'Lógica',
    teacher: 'Ana' as string | null,
    evaluationType: 'SEMESTRAL' as const,
    grades: [] as [string, number, number | null][],
    attendances: [] as boolean[],
    ...overrides,
  };

  return {
    enrollment: {
      classGroup: {
        name: 'Turma A',
        course: { name: 'Filosofia', evaluationType: o.evaluationType },
        period: {
          id: o.periodId,
          name: o.periodName,
          startDate: date(o.startDate),
        },
      },
    },
    classSubject: {
      subject: { name: o.subject, code: 'LOG', workload: 60 },
      teacher: o.teacher ? { fullName: o.teacher } : null,
    },
    grades: o.grades.map(([name, value, period]) => ({
      name,
      value,
      period,
      date: date('2026-03-10'),
    })),
    attendances: o.attendances.map((isPresent) => ({ isPresent })),
  };
}

describe('availableYears', () => {
  it('devolve os anos sem repetição, do mais recente ao mais antigo', () => {
    const rows = [
      makeRow({ startDate: '2025-02-01' }),
      makeRow({ startDate: '2026-02-01' }),
      makeRow({ startDate: '2026-08-01' }),
    ];
    expect(availableYears(rows)).toEqual([2026, 2025]);
  });

  it('considera 1º de janeiro (UTC) no próprio ano', () => {
    expect(availableYears([makeRow({ startDate: '2026-01-01' })])).toEqual([
      2026,
    ]);
  });
});

describe('buildTerms', () => {
  it('junta os períodos letivos do ano em ordem de início', () => {
    const terms = buildTerms(
      [
        makeRow({
          periodId: 'p2',
          periodName: '2026.2',
          startDate: '2026-08-01',
        }),
        makeRow(),
        makeRow({ periodId: 'old', startDate: '2025-02-01' }),
      ],
      2026,
    );
    expect(terms.map((t) => t.periodName)).toEqual(['2026.1', '2026.2']);
  });

  it('agrupa notas por período avaliativo sem calcular média', () => {
    const [term] = buildTerms(
      [
        makeRow({
          grades: [
            ['AV1', 5, 1],
            ['R1', 8, 1],
            ['AV1', 7, 2],
          ],
        }),
      ],
      2026,
    );
    expect(term.assessmentPeriods).toEqual([
      { period: 1, label: '1º Semestre' },
      { period: 2, label: '2º Semestre' },
    ]);
    expect(term.subjects[0].grades.map((g) => [g.name, g.period])).toEqual([
      ['AV1', 1],
      ['R1', 1],
      ['AV1', 2],
    ]);
    expect(term.subjects[0]).not.toHaveProperty('average');
  });

  it('cria a coluna "Sem período" apenas quando há nota sem período', () => {
    const [term] = buildTerms(
      [makeRow({ evaluationType: 'ANUAL', grades: [['Trabalho', 9, null]] })],
      2026,
    );
    expect(term.assessmentPeriods).toEqual([
      { period: 1, label: 'Período Anual' },
      { period: null, label: 'Sem período' },
    ]);
  });

  it('conta faltas e frequência', () => {
    const [term] = buildTerms(
      [makeRow({ attendances: [true, false, true] })],
      2026,
    );
    expect(term.subjects[0].attendance).toEqual({
      totalClasses: 3,
      absences: 1,
      percentage: 66.7,
    });
  });

  it('mantém disciplina sem aulas e sem notas, com frequência nula', () => {
    const [term] = buildTerms([makeRow({ teacher: null })], 2026);
    expect(term.subjects[0]).toMatchObject({
      teacherName: null,
      grades: [],
      attendance: { totalClasses: 0, absences: 0, percentage: null },
    });
  });

  it('ordena disciplinas por nome', () => {
    const [term] = buildTerms(
      [makeRow({ subject: 'Teologia' }), makeRow({ subject: 'Ética' })],
      2026,
    );
    expect(term.subjects.map((s) => s.name)).toEqual(['Ética', 'Teologia']);
  });
});
