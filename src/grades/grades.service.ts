import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { GradeType, Prisma } from '@prisma/client';
import { newGradeError, valueError } from '../grading/grade-rules';
import { summarize } from '../grading/grade-summary';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateGradeDto,
  UpdateGradeDto,
  BatchGradeDto,
} from './dto/create-grades.dto';

// Retorna quantos períodos existem conforme o tipo de avaliação do curso
function getPeriodsCount(evaluationType: string): number {
  switch (evaluationType) {
    case 'TRIMESTRAL':
      return 3;
    case 'SEMESTRAL':
      return 2;
    case 'ANUAL':
      return 1;
    default:
      return 4; // BIMESTRAL
  }
}

// Professor só opera nas próprias ofertas.
function assertTeaches(
  classSubject: { teacherId: string | null },
  user: any,
): void {
  if (
    user.roles?.includes('TEACHER') &&
    (!user.teacherId || classSubject.teacherId !== user.teacherId)
  ) {
    throw new ForbiddenException('Você não leciona esta disciplina.');
  }
}

function assertNoType(type?: GradeType, attempt?: number): void {
  if (type || attempt) {
    throw new BadRequestException(
      'Esta disciplina segue o modelo antigo e não aceita tipo de avaliação.',
    );
  }
}

function requireType(type?: GradeType): GradeType {
  if (!type) {
    throw new BadRequestException(
      'Informe o tipo da avaliação: AV1, AV2, R1 ou RF.',
    );
  }
  return type;
}

// Lançamento individual: admin e coordenação seguem como antes, mesmo
// quando o usuário também tem o papel de professor.
function assertCanGrade(
  classSubject: { teacherId: string | null },
  user: any,
): void {
  if (user.roles?.includes('ADMIN') || user.roles?.includes('COORDINATOR')) {
    return;
  }
  assertTeaches(classSubject, user);
}

@Injectable()
export class GradesService {
  constructor(private prisma: PrismaService) {}

  // 1. Lançar uma nota nova
  async create(createDto: CreateGradeDto, user: any) {
    const enrollmentSubject = await this.prisma.enrollmentSubject.findFirst({
      where: {
        id: createDto.enrollmentSubjectId,
        institutionId: user.institutionId,
      },
      include: {
        classSubject: { select: { teacherId: true, gradingMode: true } },
        grades: true,
      },
    });

    if (!enrollmentSubject) {
      throw new NotFoundException('Matrícula na disciplina não encontrada.');
    }
    assertCanGrade(enrollmentSubject.classSubject, user);

    const data = {
      institutionId: user.institutionId,
      enrollmentSubjectId: createDto.enrollmentSubjectId,
      value: createDto.value,
      date: new Date(createDto.date),
    };

    if (enrollmentSubject.classSubject.gradingMode === 'LEGACY') {
      assertNoType(createDto.type, createDto.attempt);
      if (!createDto.name) {
        throw new BadRequestException('Informe o nome da avaliação.');
      }
      return this.insert(
        {
          ...data,
          name: createDto.name,
          weight: createDto.weight || 1.0,
          period: createDto.period ?? null,
        },
        user,
      );
    }

    const type = requireType(createDto.type);
    const { grades } = enrollmentSubject;
    const attempts = grades
      .filter((g) => g.type === type)
      .map((g) => g.attempt);
    const attempt =
      createDto.attempt ?? (type === 'RF' ? Math.max(0, ...attempts) + 1 : 1);

    if (attempts.includes(attempt)) {
      throw new ConflictException(
        'Esta avaliação já foi lançada. Edite a nota existente.',
      );
    }

    const error =
      valueError(type, createDto.value) ?? newGradeError(grades, type, attempt);
    if (error) throw new BadRequestException(error);

    return this.insert(
      { ...data, name: type, type, attempt, weight: 1, period: null },
      user,
    );
  }

  private async insert(data: Prisma.GradeUncheckedCreateInput, user: any) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const grade = await tx.grade.create({ data });

        await tx.gradeAuditLog.create({
          data: {
            institutionId: user.institutionId,
            gradeId: grade.id,
            userId: user.userId,
            action: 'CREATED',
            newValue: grade.value,
          },
        });

        return grade;
      });
    } catch (error) {
      // Dois lançamentos simultâneos da mesma avaliação.
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException('Esta avaliação já foi lançada.');
      }
      throw error;
    }
  }

  private async findOwnGrade(id: string, user: any) {
    const grade = await this.prisma.grade.findFirst({
      where: { id, institutionId: user.institutionId },
      include: {
        enrollmentSubject: {
          select: { classSubject: { select: { teacherId: true } } },
        },
      },
    });

    if (!grade) throw new NotFoundException('Nota não encontrada.');
    assertCanGrade(grade.enrollmentSubject.classSubject, user);
    return grade;
  }

  // 2. Alterar uma nota existente (com auditoria)
  async update(id: string, updateDto: UpdateGradeDto, user: any) {
    const existingGrade = await this.findOwnGrade(id, user);

    if (existingGrade.type) {
      const error = valueError(existingGrade.type, updateDto.value);
      if (error) throw new BadRequestException(error);
    }

    return this.prisma.$transaction(async (tx) => {
      const updatedGrade = await tx.grade.update({
        where: { id },
        data: { value: updateDto.value },
      });

      const auditLog = await tx.gradeAuditLog.create({
        data: {
          institutionId: user.institutionId,
          gradeId: updatedGrade.id,
          userId: user.userId,
          action: 'UPDATED',
          oldValue: existingGrade.value,
          newValue: updatedGrade.value,
          reason: updateDto.reason,
        },
        include: {
          user: { select: { name: true, roles: { select: { role: true } } } },
          grade: { select: { name: true, date: true } },
        },
      });

      return { grade: updatedGrade, receipt: auditLog };
    });
  }

  // 3. Excluir uma nota
  async remove(id: string, reason: string, user: any) {
    const existingGrade = await this.findOwnGrade(id, user);

    return this.prisma.$transaction(async (tx) => {
      await tx.gradeAuditLog.create({
        data: {
          institutionId: user.institutionId,
          userId: user.userId,
          action: 'DELETED',
          oldValue: existingGrade.value,
          reason: reason || 'Exclusão manual',
        },
      });

      await tx.grade.delete({ where: { id } });
      return { message: 'Nota excluída com sucesso e auditada.' };
    });
  }

  // 4. Boletim do aluno
  async getStudentBoletim(studentId: string, user: any) {
    if (user.roles?.includes('STUDENT') && user.studentId !== studentId) {
      throw new ForbiddenException(
        'Você só pode visualizar o seu próprio boletim.',
      );
    }

    const rows = await this.prisma.enrollmentSubject.findMany({
      where: {
        enrollment: { studentId: studentId },
        institutionId: user.institutionId,
      },
      include: {
        classSubject: {
          include: {
            subject: true,
            // O aluno não recebe dados pessoais do professor.
            teacher: { select: { fullName: true } },
          },
        },
        grades: { orderBy: [{ period: 'asc' }, { date: 'asc' }] },
        attendances: true,
      },
    });

    return rows.map((row) => ({
      ...row,
      gradingMode: row.classSubject.gradingMode,
      summary: summarize(row.classSubject.gradingMode, row.grades),
    }));
  }

  // 5. Caderno de notas (grade book) — visão em grade para lançamento
  async getGradeBook(classSubjectId: string, user: any) {
    const classSubject = await this.prisma.classSubject.findFirst({
      where: {
        id: classSubjectId,
        institutionId: user.institutionId,
      },
      include: {
        subject: true,
        teacher: { select: { id: true, fullName: true } },
        classGroup: {
          include: {
            course: {
              select: {
                id: true,
                name: true,
                evaluationType: true,
                level: true,
              },
            },
            period: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!classSubject) {
      throw new NotFoundException('Disciplina não encontrada.');
    }

    // Professores só acessam disciplinas que lecionam
    if (
      user.roles?.includes('TEACHER') &&
      classSubject.teacherId !== user.teacherId
    ) {
      throw new ForbiddenException('Você não leciona esta disciplina.');
    }

    const evaluationType = classSubject.classGroup.course.evaluationType;
    const periodsCount = getPeriodsCount(evaluationType);

    // Busca todos os alunos matriculados nesta disciplina
    const enrollmentSubjects = await this.prisma.enrollmentSubject.findMany({
      where: {
        classSubjectId,
        institutionId: user.institutionId,
        enrollment: { status: 'ACTIVE' },
      },
      include: {
        enrollment: {
          include: {
            student: {
              select: {
                id: true,
                fullName: true,
                enrollmentNumber: true,
              },
            },
          },
        },
        grades: {
          orderBy: [{ period: 'asc' }, { date: 'asc' }],
        },
      },
      orderBy: {
        enrollment: { student: { fullName: 'asc' } },
      },
    });

    // Monta a estrutura organizada por período para cada aluno
    const students = enrollmentSubjects.map((es) => {
      const periods = Array.from({ length: periodsCount }, (_, i) => {
        const periodNumber = i + 1;
        const periodGrades = es.grades.filter((g) => g.period === periodNumber);

        // Média ponderada do período (mesma conta e truncamento do boletim)
        const weightedAverage = summarize('LEGACY', periodGrades).average;

        return {
          period: periodNumber,
          grades: periodGrades.map((g) => ({
            id: g.id,
            name: g.name,
            value: g.value,
            weight: g.weight,
            date: g.date,
          })),
          weightedAverage,
        };
      });

      return {
        studentId: es.enrollment.student.id,
        studentName: es.enrollment.student.fullName,
        enrollmentNumber: es.enrollment.student.enrollmentNumber,
        enrollmentSubjectId: es.id,
        subjectStatus: es.status,
        finalGrade: es.finalGrade,
        finalAttendance: es.finalAttendance,
        periods,
        grades: es.grades.map((g) => ({
          id: g.id,
          name: g.name,
          value: g.value,
          weight: g.weight,
          date: g.date,
          type: g.type,
          attempt: g.attempt,
        })),
        summary: summarize(classSubject.gradingMode, es.grades),
      };
    });

    return {
      classSubject: {
        id: classSubject.id,
        room: classSubject.room,
        subject: classSubject.subject,
        classGroup: classSubject.classGroup,
        teacher: classSubject.teacher,
      },
      gradingMode: classSubject.gradingMode,
      evaluationType,
      periodsCount,
      totalStudents: students.length,
      students,
    };
  }

  // 6. Lançamento em lote (salva todas as notas de uma avaliação de uma vez)
  async batchUpsert(dto: BatchGradeDto, user: any) {
    // Valida se a classSubject pertence à instituição do usuário
    const classSubject = await this.prisma.classSubject.findFirst({
      where: { id: dto.classSubjectId, institutionId: user.institutionId },
    });

    if (!classSubject) {
      throw new NotFoundException('Disciplina não encontrada.');
    }
    assertTeaches(classSubject, user);

    const ids = dto.grades.map((item) => item.enrollmentSubjectId);
    const enrollmentSubjects = await this.prisma.enrollmentSubject.findMany({
      where: {
        id: { in: ids },
        classSubjectId: classSubject.id,
        institutionId: user.institutionId,
      },
      include: {
        grades: true,
        enrollment: { select: { student: { select: { fullName: true } } } },
      },
    });

    // Também rejeita ids repetidos, que não casam com a contagem.
    if (enrollmentSubjects.length !== ids.length) {
      throw new BadRequestException(
        'Há alunos repetidos ou que não pertencem a esta disciplina.',
      );
    }

    const legacy = classSubject.gradingMode === 'LEGACY';
    const attempt = dto.attempt ?? 1;
    let match: Prisma.GradeWhereInput;
    let fields: { name: string; period: number | null; weight: number } & {
      type?: GradeType;
      attempt?: number;
    };

    if (legacy) {
      assertNoType(dto.type, dto.attempt);
      if (!dto.gradeName || !dto.period) {
        throw new BadRequestException(
          'Informe o nome da avaliação e o período.',
        );
      }
      match = { name: dto.gradeName, period: dto.period };
      fields = {
        name: dto.gradeName,
        period: dto.period,
        weight: dto.weight ?? 1.0,
      };
    } else {
      const type = requireType(dto.type);
      match = { type, attempt };
      fields = { name: type, period: null, weight: 1, type, attempt };

      // O lote é tudo ou nada: aponta cada aluno que impede o lançamento.
      const errors: string[] = [];
      for (const item of dto.grades) {
        const es = enrollmentSubjects.find(
          (e) => e.id === item.enrollmentSubjectId,
        )!;
        const exists = es.grades.some(
          (g) => g.type === type && g.attempt === attempt,
        );
        const error =
          valueError(type, item.value) ??
          (exists ? null : newGradeError(es.grades, type, attempt));
        if (error) {
          errors.push(`${es.enrollment.student.fullName}: ${error}`);
        }
      }
      if (errors.length > 0) {
        throw new BadRequestException(errors.join(' | '));
      }
    }

    const gradeDate = new Date(dto.date);

    return this.prisma.$transaction(async (tx) => {
      let created = 0;
      let updated = 0;

      for (const item of dto.grades) {
        const existing = await tx.grade.findFirst({
          where: {
            ...match,
            enrollmentSubjectId: item.enrollmentSubjectId,
            institutionId: user.institutionId,
          },
        });

        const grade = existing
          ? await tx.grade.update({
              where: { id: existing.id },
              data: { value: item.value, date: gradeDate },
            })
          : await tx.grade.create({
              data: {
                ...fields,
                institutionId: user.institutionId,
                enrollmentSubjectId: item.enrollmentSubjectId,
                value: item.value,
                date: gradeDate,
              },
            });

        await tx.gradeAuditLog.create({
          data: {
            institutionId: user.institutionId,
            gradeId: grade.id,
            userId: user.userId,
            action: existing ? 'UPDATED' : 'CREATED',
            oldValue: existing?.value,
            newValue: item.value,
            reason: existing
              ? 'Lançamento em lote via caderno de notas'
              : undefined,
          },
        });

        if (existing) updated++;
        else created++;
      }

      return {
        message: `Lançamento concluído: ${created} criadas, ${updated} atualizadas.`,
        created,
        updated,
      };
    });
  }
}
