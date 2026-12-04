import { Prisma } from '@prisma/client';

/** Somente o que o boletim exibe — nenhum dado pessoal do professor além do nome. */
export const reportCardSelect = {
  enrollment: {
    select: {
      classGroup: {
        select: {
          name: true,
          course: { select: { name: true, evaluationType: true } },
          period: { select: { id: true, name: true, startDate: true } },
        },
      },
    },
  },
  classSubject: {
    select: {
      gradingMode: true,
      subject: { select: { name: true, code: true, workload: true } },
      teacher: { select: { fullName: true } },
    },
  },
  grades: {
    select: {
      name: true,
      value: true,
      period: true,
      date: true,
      type: true,
      attempt: true,
      weight: true,
    },
    orderBy: [{ period: 'asc' }, { date: 'asc' }, { name: 'asc' }],
  },
  attendances: { select: { isPresent: true } },
} satisfies Prisma.EnrollmentSubjectSelect;

export type ReportCardRow = Prisma.EnrollmentSubjectGetPayload<{
  select: typeof reportCardSelect;
}>;
