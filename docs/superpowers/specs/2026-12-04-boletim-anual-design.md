# Boletim anual por aluno — design (aprovado em 04/12/2026)

## Intenção
Emitir o boletim do ano letivo de um aluno com o que já está lançado, antes de implementar
as regras do regulamento de avaliação.

## Objetivos
- Notas como lançadas, agrupadas por período avaliativo, e faltas por disciplina.
- Emissão em PDF por admin e coordenação; aluno baixa apenas o próprio.

## Fora do escopo
Média, situação, AV1/R1/RF, mudanças no lançamento de notas, migrations, endpoint antigo.

## Abordagens
- **A. Espelho (escolhida):** sem média nem situação; não publica cálculo incorreto.
- B. Média ponderada parcial: divergiria do regulamento onde houver R1/RF.

## Desenho
- `GET /report-cards/students/:studentId?year=2026` (módulo `report-cards`).
- Ano = ano (UTC) de `AcademicPeriod.startDate`; vale para período anual ou semestral.
- ADMIN: qualquer aluno da instituição. COORDINATOR: só matrículas dos seus cursos.
  STUDENT: só o próprio. Professor sem outro perfil não emite.
- Do professor retorna apenas o nome.
- Web: botão "Boletim" na lista de alunos e na tela do aluno, seleção de ano e PDF.

## Decisões de implementação (de quem implementa)
- `year` opcional (padrão: ano mais recente); a resposta traz `availableYears`.
- Matrículas `CANCELLED` ficam de fora.
- Toda ausência conta como falta, justificada ou não. Sem aulas: frequência vazia.
- Nota sem período aparece como "Sem período".
