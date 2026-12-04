import type { GradeType } from '@prisma/client';
import { PASSING_GRADE, summarize, type SummaryGrade } from './grade-summary';

const R1_MAX = 9;

/** Regras sobre o valor, válidas para lançamento e correção. */
export function valueError(type: GradeType, value: number): string | null {
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-6) {
    return 'A nota aceita no máximo duas casas decimais.';
  }
  if (type === 'R1' && value > R1_MAX) {
    return 'A reavaliação (R1) vale no máximo 9,0.';
  }
  return null;
}

/** Elegibilidade para lançar uma nota que o aluno ainda não tem. */
export function newGradeError(
  existing: SummaryGrade[],
  type: GradeType,
  attempt: number,
): string | null {
  if (type !== 'RF' && attempt !== 1) {
    return 'Somente a RF tem mais de uma aplicação.';
  }

  const summary = summarize('REGULATION', existing);

  if (type === 'R1') {
    if (summary.av1 === null) return 'A R1 exige a AV1 lançada.';
    if (summary.av1 > PASSING_GRADE) {
      return 'A R1 é permitida apenas com AV1 menor ou igual a 6,0.';
    }
  }

  if (type === 'RF') {
    if (summary.finalGrade === null) return 'A RF exige AV1 e AV2 lançadas.';
    if (summary.finalGrade >= PASSING_GRADE) {
      return 'Aluno já aprovado, não cabe RF.';
    }
    if (attempt > 1 && !summary.rf.some((r) => r.attempt === attempt - 1)) {
      return `Lance antes a ${attempt - 1}ª aplicação da RF.`;
    }
  }

  return null;
}
