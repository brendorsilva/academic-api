import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { GradesService } from './grades.service';
import type { PrismaService } from '../prisma/prisma.service';

type Grade = {
  type: string | null;
  attempt: number;
  value: number;
  weight: number;
};

const g = (type: string, value: number, attempt = 1): Grade => ({
  type,
  value,
  attempt,
  weight: 1,
});

const teacher = {
  userId: 'u1',
  institutionId: 'i1',
  roles: ['TEACHER'],
  teacherId: 't1',
};
const otherTeacher = { ...teacher, teacherId: 't2' };

function setup(
  options: { mode?: 'LEGACY' | 'REGULATION'; grades?: Grade[] } = {},
) {
  const { mode = 'REGULATION', grades = [] } = options;
  const classSubject = { id: 'cs1', teacherId: 't1', gradingMode: mode };
  const create = jest.fn(({ data }: { data: object }) => ({
    id: 'g1',
    ...data,
  }));
  const tx = {
    grade: {
      create,
      update: jest.fn(),
      delete: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    gradeAuditLog: { create: jest.fn() },
  };
  const prisma = {
    enrollmentSubject: {
      findFirst: jest.fn().mockResolvedValue({ classSubject, grades }),
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'es1',
          grades,
          enrollment: { student: { fullName: 'Aluno Um' } },
        },
      ]),
    },
    classSubject: { findFirst: jest.fn().mockResolvedValue(classSubject) },
    grade: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'g1',
        type: 'R1',
        value: 5,
        enrollmentSubject: { classSubject },
      }),
    },
    $transaction: (run: (client: typeof tx) => unknown) => run(tx),
  };

  return {
    service: new GradesService(prisma as unknown as PrismaService),
    prisma,
    create,
  };
}

const dto = { enrollmentSubjectId: 'es1', value: 8, date: '2026-12-10' };
const batch = {
  classSubjectId: 'cs1',
  date: '2026-12-10',
  grades: [{ enrollmentSubjectId: 'es1', value: 8 }],
};

describe('GradesService.create', () => {
  it('grava a nota tipada com nome, peso e período padronizados', async () => {
    const { service, create } = setup();
    await service.create(
      { ...dto, type: 'AV1', name: 'qualquer', weight: 5, period: 2 },
      teacher,
    );
    expect(create.mock.calls[0][0].data).toMatchObject({
      name: 'AV1',
      type: 'AV1',
      attempt: 1,
      weight: 1,
      period: null,
    });
  });

  it('numera a próxima aplicação da RF', async () => {
    const { service, create } = setup({
      grades: [g('AV1', 3), g('AV2', 3), g('RF', 4)],
    });
    await service.create({ ...dto, type: 'RF' }, teacher);
    expect(create.mock.calls[0][0].data).toMatchObject({ attempt: 2 });
  });

  it('recusa avaliação repetida, sem tipo ou R1 inelegível', async () => {
    const { service } = setup({ grades: [g('AV1', 8)] });
    await expect(
      service.create({ ...dto, type: 'AV1' }, teacher),
    ).rejects.toThrow(ConflictException);
    await expect(
      service.create({ ...dto, name: 'Prova' }, teacher),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.create({ ...dto, type: 'R1' }, teacher),
    ).rejects.toThrow(/6,0/);
  });

  it('modelo antigo aceita nome livre e recusa tipo', async () => {
    const { service, create } = setup({ mode: 'LEGACY' });
    await expect(
      service.create({ ...dto, type: 'AV1' }, teacher),
    ).rejects.toThrow(BadRequestException);
    await service.create({ ...dto, name: 'Prova 1', period: 1 }, teacher);
    expect(create.mock.calls[0][0].data).toMatchObject({
      name: 'Prova 1',
      period: 1,
    });
  });

  it('professor de outra disciplina não lança', async () => {
    const { service, create } = setup();
    await expect(
      service.create({ ...dto, type: 'AV1' }, otherTeacher),
    ).rejects.toThrow(ForbiddenException);
    expect(create).not.toHaveBeenCalled();
  });
});

describe('GradesService.update/remove', () => {
  it('professor de outra disciplina não altera nem exclui', async () => {
    const { service } = setup();
    await expect(
      service.update('g1', { value: 7 }, otherTeacher),
    ).rejects.toThrow(ForbiddenException);
    await expect(service.remove('g1', 'x', otherTeacher)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('nota de outra instituição não é encontrada', async () => {
    const { service, prisma } = setup();
    prisma.grade.findFirst.mockResolvedValue(null);
    await expect(service.remove('g1', 'x', teacher)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('correção da R1 respeita o teto de 9,0', async () => {
    const { service } = setup();
    await expect(service.update('g1', { value: 9.5 }, teacher)).rejects.toThrow(
      /9,0/,
    );
  });
});

describe('GradesService.batchUpsert', () => {
  it('rejeita o lote inteiro e informa o aluno inelegível', async () => {
    const { service, create } = setup({
      grades: [g('AV1', 8), g('AV2', 8)],
    });
    await expect(
      service.batchUpsert({ ...batch, type: 'RF' }, teacher),
    ).rejects.toThrow(/Aluno Um/);
    expect(create).not.toHaveBeenCalled();
  });

  it('recusa matrícula de outra disciplina', async () => {
    const { service, prisma } = setup();
    prisma.enrollmentSubject.findMany.mockResolvedValue([]);
    await expect(
      service.batchUpsert({ ...batch, type: 'AV1' }, teacher),
    ).rejects.toThrow(BadRequestException);
  });

  it('cria a avaliação tipada', async () => {
    const { service, create } = setup();
    await service.batchUpsert({ ...batch, type: 'AV2' }, teacher);
    expect(create.mock.calls[0][0].data).toMatchObject({
      type: 'AV2',
      name: 'AV2',
      attempt: 1,
    });
  });
});

describe('GradesService - gestor que também leciona', () => {
  const manager = { ...otherTeacher, roles: ['COORDINATOR', 'TEACHER'] };

  it('continua lançando e corrigindo notas individuais', async () => {
    const { service, create } = setup();
    await service.create({ ...dto, type: 'AV1' }, manager);
    await expect(service.remove('g1', 'x', manager)).resolves.toBeDefined();
    expect(create).toHaveBeenCalled();
  });

  it('no lote, mantém a restrição que já existia', async () => {
    const { service } = setup();
    await expect(
      service.batchUpsert({ ...batch, type: 'AV1' }, manager),
    ).rejects.toThrow(ForbiddenException);
  });
});
