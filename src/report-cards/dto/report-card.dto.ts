import { ApiProperty } from '@nestjs/swagger';
import { GradeType, GradingMode } from '@prisma/client';

export class ReportCardStudentDto {
  @ApiProperty() id!: string;
  @ApiProperty() fullName!: string;
  @ApiProperty({ type: String, nullable: true })
  enrollmentNumber!: string | null;
}

export class ReportCardAssessmentPeriodDto {
  @ApiProperty({ type: Number, nullable: true, example: 1 })
  period!: number | null;

  @ApiProperty({ example: '1º Semestre' })
  label!: string;
}

export class ReportCardGradeDto {
  @ApiProperty({ example: 'AV1' }) name!: string;
  @ApiProperty({ example: 8.5 }) value!: number;
  @ApiProperty({ type: Number, nullable: true }) period!: number | null;
  @ApiProperty({ example: '2026-03-10' }) date!: string;
  @ApiProperty({ enum: GradeType, nullable: true }) type!: GradeType | null;
  @ApiProperty({ example: 1 }) attempt!: number;
}

export class ReportCardRecoveryDto {
  @ApiProperty() attempt!: number;
  @ApiProperty() value!: number;
}

export class ReportCardSummaryDto {
  @ApiProperty({ type: Number, nullable: true }) av1!: number | null;
  @ApiProperty({ type: Number, nullable: true }) r1!: number | null;
  @ApiProperty({ type: Number, nullable: true }) av2!: number | null;
  @ApiProperty({ type: Number, nullable: true }) average!: number | null;
  @ApiProperty({ type: [ReportCardRecoveryDto] })
  rf!: ReportCardRecoveryDto[];
  @ApiProperty({ type: Number, nullable: true }) finalGrade!: number | null;
  @ApiProperty({
    enum: ['APPROVED', 'RECOVERY', 'IN_PROGRESS'],
    nullable: true,
  })
  status!: 'APPROVED' | 'RECOVERY' | 'IN_PROGRESS' | null;
}

export class ReportCardAttendanceDto {
  @ApiProperty() totalClasses!: number;
  @ApiProperty() absences!: number;
  @ApiProperty({ type: Number, nullable: true, example: 92.5 })
  percentage!: number | null;
}

export class ReportCardSubjectDto {
  @ApiProperty() name!: string;
  @ApiProperty() code!: string;
  @ApiProperty() workload!: number;
  @ApiProperty({ type: String, nullable: true }) teacherName!: string | null;
  @ApiProperty({ enum: GradingMode }) gradingMode!: GradingMode;
  @ApiProperty() summary!: ReportCardSummaryDto;
  @ApiProperty({ type: [ReportCardGradeDto] }) grades!: ReportCardGradeDto[];
  @ApiProperty() attendance!: ReportCardAttendanceDto;
}

export class ReportCardTermDto {
  @ApiProperty() periodId!: string;
  @ApiProperty({ example: '2026.1' }) periodName!: string;
  @ApiProperty() classGroupName!: string;
  @ApiProperty() courseName!: string;
  @ApiProperty({ type: [ReportCardAssessmentPeriodDto] })
  assessmentPeriods!: ReportCardAssessmentPeriodDto[];
  @ApiProperty({ type: [ReportCardSubjectDto] })
  subjects!: ReportCardSubjectDto[];
}

export class ReportCardDto {
  @ApiProperty() student!: ReportCardStudentDto;
  @ApiProperty({ type: Number, nullable: true, example: 2026 })
  year!: number | null;
  @ApiProperty({ type: [Number], example: [2026, 2025] })
  availableYears!: number[];
  @ApiProperty({ type: [ReportCardTermDto] }) terms!: ReportCardTermDto[];
}
