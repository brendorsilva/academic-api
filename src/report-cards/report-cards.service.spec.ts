import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser, ReportCardsService } from './report-cards.service';

const student = { id: 's1', fullName: 'João', enrollmentNumber: '001' };

const user = (overrides: Partial<AuthenticatedUser>): AuthenticatedUser => ({
  userId: 'u1',
  institutionId: 'i1',
  roles: ['ADMIN'],
  ...overrides,
});

const row = {
  enrollment: {
    classGroup: {
      name: 'Turma A',
      course: { name: 'Filosofia', evaluationType: 'SEMESTRAL' },
      period: {
        id: 'p1',
        name: '2026.1',
        startDate: new Date('2026-02-01T00:00:00Z'),
      },
    },
  },
  classSubject: {
    subject: { name: 'Lógica', code: 'LOG', workload: 60 },
    teacher: null,
  },
  grades: [],
  attendances: [],
};

interface FindArgs {
  where: Prisma.EnrollmentSubjectWhereInput;
}

describe('ReportCardsService', () => {
  const findStudent = jest.fn<Promise<typeof student | null>, [unknown]>();
  const findRows = jest.fn<Promise<(typeof row)[]>, [FindArgs]>();
  const service = new ReportCardsService({
    student: { findFirst: findStudent },
    enrollmentSubject: { findMany: findRows },
  } as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    findStudent.mockResolvedValue(student);
    findRows.mockResolvedValue([row]);
  });

  const enrollmentFilter = () =>
    findRows.mock.calls[0][0].where.enrollment as Prisma.EnrollmentWhereInput;

  it('usa o ano mais recente quando não informado', async () => {
    const result = await service.getStudentReportCard('s1', user({}));
    expect(result.year).toBe(2026);
    expect(result.availableYears).toEqual([2026]);
    expect(result.terms).toHaveLength(1);
  });

  it('restringe à instituição e ignora matrículas canceladas', async () => {
    await service.getStudentReportCard('s1', user({}));
    expect(findStudent).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 's1', institutionId: 'i1' },
      }),
    );
    expect(findRows.mock.calls[0][0].where.institutionId).toBe('i1');
    expect(enrollmentFilter()).toEqual({
      studentId: 's1',
      status: { not: 'CANCELLED' },
    });
  });

  it('aluno de outra instituição: 404', async () => {
    findStudent.mockResolvedValue(null);
    await expect(
      service.getStudentReportCard('s1', user({})),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(findRows).not.toHaveBeenCalled();
  });

  it('aluno pedindo boletim de outro: 403 sem consultar o banco', async () => {
    await expect(
      service.getStudentReportCard(
        's1',
        user({ roles: ['STUDENT'], studentId: 's2' }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(findStudent).not.toHaveBeenCalled();
  });

  it('aluno vê o próprio boletim', async () => {
    const result = await service.getStudentReportCard(
      's1',
      user({ roles: ['STUDENT'], studentId: 's1' }),
    );
    expect(result.student).toEqual(student);
  });

  it('coordenador só consulta matrículas dos seus cursos', async () => {
    await service.getStudentReportCard('s1', user({ roles: ['COORDINATOR'] }));
    expect(enrollmentFilter().classGroup).toEqual({
      course: { coordinatorId: 'u1' },
    });
  });

  it('coordenador fora dos seus cursos: 404', async () => {
    findRows.mockResolvedValue([]);
    await expect(
      service.getStudentReportCard('s1', user({ roles: ['COORDINATOR'] })),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('professor sem outro perfil: 403', async () => {
    await expect(
      service.getStudentReportCard('s1', user({ roles: ['TEACHER'] })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('ano sem matrícula: lista vazia', async () => {
    const result = await service.getStudentReportCard('s1', user({}), 2024);
    expect(result).toMatchObject({ year: 2024, terms: [] });
  });
});
