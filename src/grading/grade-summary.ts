import type { GradeType, GradingMode } from '@prisma/client';

export const PASSING_GRADE = 6;

export interface SummaryGrade {
  type: GradeType | null;
  attempt: number;
  value: number;
  weight: number;
}

export type GradeStatus = 'APPROVED' | 'RECOVERY' | 'IN_PROGRESS';

export interface GradeSummary {
  av1: number | null;
  r1: number | null;
  av2: number | null;
  average: number | null;
  rf: { attempt: number; value: number }[];
  finalGrade: number | null;
  status: GradeStatus | null;
}

// Contas em centésimos inteiros para não herdar erro de ponto flutuante.
const toCents = (value: number) => Math.round(value * 100);
const truncate = (cents: number) => Math.floor(cents + 1e-6) / 100;

export function summarize(
  mode: GradingMode,
  grades: SummaryGrade[],
): GradeSummary {
  const valueOf = (type: GradeType) =>
    grades.find((g) => g.type === type)?.value ?? null;

  const summary: GradeSummary = {
    av1: valueOf('AV1'),
    r1: valueOf('R1'),
    av2: valueOf('AV2'),
    average: null,
    rf: grades
      .filter((g) => g.type === 'RF')
      .map(({ attempt, value }) => ({ attempt, value }))
      .sort((a, b) => a.attempt - b.attempt),
    finalGrade: null,
    status: null,
  };

  if (mode === 'LEGACY') {
    const weights = grades.reduce((sum, g) => sum + g.weight, 0);
    if (weights > 0) {
      const total = grades.reduce(
        (sum, g) => sum + toCents(g.value) * g.weight,
        0,
      );
      summary.average = truncate(total / weights);
    }
    return summary;
  }

  const { av1, r1, av2 } = summary;
  if (av1 === null || av2 === null) {
    return { ...summary, status: 'IN_PROGRESS' };
  }

  const first = Math.max(av1, r1 ?? av1);
  const average = truncate((toCents(first) + toCents(av2)) / 2);
  const finalGrade = Math.max(average, ...summary.rf.map((r) => r.value));

  return {
    ...summary,
    average,
    finalGrade,
    status: finalGrade >= PASSING_GRADE ? 'APPROVED' : 'RECOVERY',
  };
}
