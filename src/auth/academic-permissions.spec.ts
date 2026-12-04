import { ExecutionContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ClassSubjectsController } from '../class-subjects/class-subjects.controller';
import { ClassSubjectsService } from '../class-subjects/class-subjects.service';
import { EnrollmentsController } from '../enrollments/enrollments.controller';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import { JwtAuthGuard } from './jwt-auth.guard';

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
const ALL = ['ADMIN', 'COORDINATOR', 'TEACHER', 'STUDENT'];

const ROUTES: [Method, string, string[]][] = [
  ['GET', '/class-subjects', ['ADMIN', 'COORDINATOR', 'TEACHER']],
  ['GET', '/class-subjects/x', ['ADMIN', 'COORDINATOR', 'TEACHER']],
  ['POST', '/class-subjects', ['ADMIN', 'COORDINATOR']],
  ['PATCH', '/class-subjects/x', ['ADMIN', 'COORDINATOR']],
  ['DELETE', '/class-subjects/x', ['ADMIN', 'COORDINATOR']],
  ['GET', '/enrollments', ['ADMIN', 'COORDINATOR', 'STUDENT']],
  ['GET', '/enrollments/x', ['ADMIN', 'COORDINATOR', 'STUDENT']],
  ['POST', '/enrollments', ['ADMIN', 'COORDINATOR']],
  ['DELETE', '/enrollments/x', ['ADMIN', 'COORDINATOR']],
];

describe('Permissões de ofertas e matrículas', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const service = {
      create: () => ({}),
      findAll: () => [],
      findOne: () => ({}),
      update: () => ({}),
      remove: () => ({}),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [ClassSubjectsController, EnrollmentsController],
      providers: [
        { provide: ClassSubjectsService, useValue: service },
        { provide: EnrollmentsService, useValue: service },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest<{
            headers: Record<string, string>;
            user: { roles: string[] };
          }>();
          req.user = { roles: [req.headers['x-role']] };
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(() => app.close());

  const cases = ROUTES.flatMap(([method, url, allowed]) =>
    ALL.map((role) => [method, url, role, allowed.includes(role)] as const),
  );

  it.each(cases)(
    '%s %s como %s: permitido=%s',
    async (method, url, role, ok) => {
      const res = await app.inject({
        method,
        url,
        headers: { 'x-role': role },
        payload: method === 'POST' || method === 'PATCH' ? {} : undefined,
      });

      expect(res.statusCode !== 403).toBe(ok);
    },
  );
});
