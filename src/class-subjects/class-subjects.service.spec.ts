import { ClassSubjectsService } from './class-subjects.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('ClassSubjectsService.findOne - escopo do professor', () => {
  type Args = { where: Record<string, unknown> };
  const findFirst = jest.fn<Promise<{ id: string }>, [Args]>();
  findFirst.mockResolvedValue({ id: 'cs1' });
  const service = new ClassSubjectsService({
    classSubject: { findFirst },
  } as unknown as PrismaService);
  const lastWhere = () => findFirst.mock.lastCall![0].where;

  it('professor só enxerga a própria oferta', async () => {
    await service.findOne('cs1', {
      institutionId: 'i1',
      roles: ['TEACHER'],
      teacherId: 't1',
    });
    expect(lastWhere()).toMatchObject({ teacherId: 't1' });
  });

  it('professor sem vínculo não recebe filtro vazio', async () => {
    await service.findOne('cs1', { institutionId: 'i1', roles: ['TEACHER'] });
    expect(lastWhere().teacherId).toBe('');
  });

  it('admin que também leciona vê qualquer oferta', async () => {
    await service.findOne('cs1', {
      institutionId: 'i1',
      roles: ['ADMIN', 'TEACHER'],
      teacherId: 't1',
    });
    expect(lastWhere()).not.toHaveProperty('teacherId');
  });
});
