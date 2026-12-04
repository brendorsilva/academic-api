# Boletim anual Implementation Plan

> **For agentic workers:** execução nativa (superpowers:executing-plans).

**Goal:** boletim anual por aluno (espelho de notas e faltas) em API e PDF.
**Architecture:** montagem em função pura; service cuida de permissão e consulta; PDF gerado no front.
**Tech Stack:** NestJS 11 + Fastify, Prisma 7, class-validator, Jest; React + Vite, jsPDF, Vitest.
**Spec:** docs/superpowers/specs/2026-12-04-boletim-anual-design.md

## Global Constraints
Sem migrations; sem alterar endpoints existentes; sem média/situação; sem dependências novas.

## Review Focus
1. Aluno pedindo boletim de outro: 403.
2. Coordenador pedindo aluno fora dos seus cursos: 404, sem vazar nome.
3. Aluno de outra instituição: 404.
4. Disciplina sem aulas ou sem notas: aparece, com frequência vazia.
5. Ano sem matrícula: lista vazia, sem erro.

### Task 1: montagem (`src/report-cards/report-card.builder.ts` + spec)
- [ ] Testes: agrupamento por período letivo e avaliativo, faltas, frequência nula, nota sem período
- [ ] `availableYears(rows)`, `buildTerms(rows, year): ReportCardTerm[]`

### Task 2: service, controller, módulo (`src/report-cards/`) + spec
- [ ] Testes de permissão (Review Focus 1, 2, 3, 5)
- [ ] `ReportCardsService.getStudentReportCard(studentId, user, year?)`
- [ ] Rota com Swagger e registro no `AppModule`

### Task 3: web
- [ ] `services/report-cards.service.ts`, `utils/report-card-pdf.ts` + teste das linhas
- [ ] `components/report-card/ReportCardDialog.tsx`; botões em `StudentsPage` e `StudentGradesPage`

### Task 4: verificação ponta a ponta com MariaDB local
