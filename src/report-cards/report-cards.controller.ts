import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ReportCardQueryDto } from './dto/report-card-query.dto';
import { ReportCardDto } from './dto/report-card.dto';
import {
  type AuthenticatedUser,
  ReportCardsService,
} from './report-cards.service';

@ApiTags('Boletim')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('report-cards')
export class ReportCardsController {
  constructor(private readonly reportCardsService: ReportCardsService) {}

  @Get('students/:studentId')
  @Roles(Role.ADMIN, Role.COORDINATOR, Role.STUDENT)
  @ApiOperation({
    summary: 'Boletim anual do aluno',
    description:
      'Notas como lançadas e frequência por disciplina, sem média nem situação.',
  })
  @ApiOkResponse({ type: ReportCardDto })
  @ApiForbiddenResponse({ description: 'Perfil sem acesso a este aluno' })
  @ApiNotFoundResponse({ description: 'Aluno não encontrado no seu escopo' })
  getStudentReportCard(
    @Param('studentId') studentId: string,
    @Query(new ValidationPipe({ transform: true, whitelist: true }))
    query: ReportCardQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ReportCardDto> {
    return this.reportCardsService.getStudentReportCard(
      studentId,
      user,
      query.year,
    );
  }
}
