import { EvaluationType } from '@prisma/client';
import { summarize } from '../grading/grade-summary';
import type { ReportCardRow } from './report-card.query';
import type {
  ReportCardAssessmentPeriodDto,
  ReportCardSubjectDto,
  ReportCardTermDto,
} from './dto/report-card.dto';

export type { ReportCardRow };

const PERIODS: Record<EvaluationType, { count: number; unit: string }> = {
  BIMESTRAL: { count: 4, unit: 'Bimestre' },
  TRIMESTRAL: { count: 3, unit: 'Trimestre' },
  SEMESTRAL: { count: 2, unit: 'Semestre' },
  ANUAL: { count: 1, unit: 'Anual' },
};

const yearOf = (row: ReportCardRow): number =>
  row.enrollment.classGroup.period.startDate.getUTCFullYear();

export function availableYears(rows: ReportCardRow[]): number[] {
  return [...new Set(rows.map(yearOf))].sort((a, b) => b - a);
}

export function buildTerms(
  rows: ReportCardRow[],
  year: number,
): ReportCardTermDto[] {
  const groups = new Map<string, ReportCardRow[]>();

  const ofYear = rows
    .filter((row) => yearOf(row) === year)
    .sort(
      (a, b) =>
        a.enrollment.classGroup.period.startDate.getTime() -
        b.enrollment.classGroup.period.startDate.getTime(),
    );

  for (const row of ofYear) {
    const { period, name, course } = row.enrollment.classGroup;
    const key = JSON.stringify([period.id, name, course.name]);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  return [...groups.values()].map((termRows) => {
    const { period, name, course } = termRows[0].enrollment.classGroup;

    return {
      periodId: period.id,
      periodName: period.name,
      classGroupName: name,
      courseName: course.name,
      assessmentPeriods: assessmentPeriods(course.evaluationType, termRows),
      subjects: termRows
        .map(toSubject)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    };
  });
}

function assessmentPeriods(
  type: EvaluationType,
  rows: ReportCardRow[],
): ReportCardAssessmentPeriodDto[] {
  const { count, unit } = PERIODS[type];
  // Colunas por período só existem para as disciplinas do modelo antigo.
  const grades = rows
    .filter((row) => row.classSubject.gradingMode === 'LEGACY')
    .flatMap((row) => row.grades);
  // Notas fora do intervalo do regime também ganham coluna, para nada sumir.
  const last = Math.max(count, ...grades.map((g) => g.period ?? 0));

  const columns: ReportCardAssessmentPeriodDto[] = Array.from(
    { length: last },
    (_, index) => ({
      period: index + 1,
      label: type === 'ANUAL' ? 'Período Anual' : `${index + 1}º ${unit}`,
    }),
  );

  if (grades.some((g) => g.period === null)) {
    columns.push({ period: null, label: 'Sem período' });
  }

  return columns;
}

function toSubject(row: ReportCardRow): ReportCardSubjectDto {
  const { subject, teacher, gradingMode } = row.classSubject;
  const totalClasses = row.attendances.length;
  const absences = row.attendances.filter((a) => !a.isPresent).length;

  return {
    name: subject.name,
    code: subject.code,
    workload: subject.workload,
    teacherName: teacher?.fullName ?? null,
    gradingMode,
    summary: summarize(gradingMode, row.grades),
    grades: row.grades.map((g) => ({
      name: g.name,
      value: g.value,
      period: g.period,
      date: g.date.toISOString().slice(0, 10),
      type: g.type,
      attempt: g.attempt,
    })),
    attendance: {
      totalClasses,
      absences,
      percentage:
        totalClasses === 0
          ? null
          : Math.round(((totalClasses - absences) / totalClasses) * 1000) / 10,
    },
  };
}
