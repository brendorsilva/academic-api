import { valueError, newGradeError } from './grade-rules';
import type { SummaryGrade } from './grade-summary';

const g = (
  type: SummaryGrade['type'],
  value: number,
  attempt = 1,
): SummaryGrade => ({ type, value, attempt, weight: 1 });

describe('valueError', () => {
  it('R1 vale no máximo 9,0', () => {
    expect(valueError('R1', 9)).toBeNull();
    expect(valueError('R1', 9.01)).toMatch(/9,0/);
    expect(valueError('AV1', 10)).toBeNull();
  });

  it('aceita até duas casas', () => {
    expect(valueError('AV1', 8.57)).toBeNull();
    expect(valueError('AV1', 8.575)).toMatch(/duas casas/);
  });
});

describe('newGradeError', () => {
  it('R1 exige AV1 menor ou igual a 6,0', () => {
    expect(newGradeError([], 'R1', 1)).toMatch(/AV1/);
    expect(newGradeError([g('AV1', 6.01)], 'R1', 1)).toMatch(/6,0/);
    expect(newGradeError([g('AV1', 6)], 'R1', 1)).toBeNull();
  });

  it('só a RF tem mais de uma aplicação', () => {
    expect(newGradeError([], 'AV1', 2)).toMatch(/aplicação/);
  });

  it('RF exige AV1, AV2 e média abaixo de 6,0', () => {
    expect(newGradeError([g('AV1', 3)], 'RF', 1)).toMatch(/AV1 e AV2/);
    expect(newGradeError([g('AV1', 6), g('AV2', 6)], 'RF', 1)).toMatch(
      /aprovado/,
    );
    expect(newGradeError([g('AV1', 5), g('AV2', 5)], 'RF', 1)).toBeNull();
  });

  it('aplicações da RF são sequenciais e param na aprovação', () => {
    const base = [g('AV1', 3), g('AV2', 3)];
    expect(newGradeError(base, 'RF', 2)).toMatch(/1ª/);
    expect(newGradeError([...base, g('RF', 4)], 'RF', 2)).toBeNull();
    expect(newGradeError([...base, g('RF', 6)], 'RF', 2)).toMatch(/aprovado/);
  });
});
