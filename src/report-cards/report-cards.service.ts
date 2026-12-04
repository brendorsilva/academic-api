import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { availableYears, buildTerms } from './report-card.builder';
import { reportCardSelect } from './report-card.query';
import type { ReportCardDto } from './dto/report-card.dto';

export interface AuthenticatedUser {
  userId: string;
  institutionId: string;
  roles: Role[];
  studentId?: string | null;
}

@Injectable()
export class ReportCardsService {
  constructor(private readonly prisma: PrismaService) {}

  async getStudentReportCard(
    studentId: string,
    user: AuthenticatedUser,
    year?: number,
  ): Promise<ReportCardDto> {
    const scope = this.enrollmentScope(studentId, user);

    const student = await this.prisma.student.findFirst({
      where: { id: studentId, institutionId: user.institutionId },
      select: { id: true, fullName: true, enrollmentNumber: true },
    });
    if (!student) throw new NotFoundException('Aluno não encontrado.');

    const rows = await this.prisma.enrollmentSubject.findMany({
      where: { institutionId: user.institutionId, enrollment: scope },
      select: reportCardSelect,
    });

    // Coordenador sem nenhuma matrícula do aluno nos seus cursos não o enxerga.
    if (scope.classGroup && rows.length === 0) {
      throw new NotFoundException('Aluno não encontrado.');
    }

    const years = availableYears(rows);
    const selectedYear = year ?? years[0] ?? null;

    return {
      student,
      year: selectedYear,
      availableYears: years,
      terms: selectedYear === null ? [] : buildTerms(rows, selectedYear),
    };
  }

  /** Filtro de matrículas visíveis ao usuário; lança 403 se não houver nenhuma. */
  private enrollmentScope(
    studentId: string,
    user: AuthenticatedUser,
  ): Prisma.EnrollmentWhereInput {
    const base: Prisma.EnrollmentWhereInput = {
      studentId,
      status: { not: 'CANCELLED' },
    };

    if (user.roles.includes('ADMIN') || user.studentId === studentId) {
      return base;
    }

    if (user.roles.includes('COORDINATOR')) {
      return {
        ...base,
        classGroup: { course: { coordinatorId: user.userId } },
      };
    }

    throw new ForbiddenException(
      'Você não tem permissão para emitir este boletim.',
    );
  }
}
