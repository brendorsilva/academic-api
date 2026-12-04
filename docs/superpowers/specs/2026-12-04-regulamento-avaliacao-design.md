# Regulamento de avaliação (AV1, AV2, R1, RF), média no boletim e assinatura

Data: 2026-12-04 · Repositórios: `academic-api`, `academic-web` · Status: **aprovado em 04/12/2026**

## Objetivo
Aplicar o regulamento do Instituto São João Newman às disciplinas ainda sem nota, mostrar a média
no boletim (inclusive das antigas) e incluir a linha de assinatura. Nenhuma nota já lançada é alterada.

## Regras confirmadas
- Média = (AV1 + AV2) / 2. Aprova com 6,0 ou mais. Sem arredondamento: trunca em duas casas (5,995 → 5,99).
- R1: opcional, só com AV1 <= 6,0, máximo 9,0, uma única. Vale a maior entre AV1 e R1.
- RF: para média < 6,0, reaplicável, de 0 a 10. Nota final = maior entre a média e as RFs.
- Frequência não reprova. Quem lança nota hoje continua lançando. Regra fixa no código.

## Abordagens consideradas
1. **Tipo na nota + modo na oferta (escolhida).** Explícito, migração aditiva, histórico intacto.
2. Reconhecer AV1/AV2 pelo nome: sem migração, mas os nomes atuais são livres e inconsistentes.
3. Motor de regras configurável por instituição: desnecessário, o sistema atende uma só.

## Banco (migração aditiva)
- `enum GradingMode { LEGACY REGULATION }`; `ClassSubject.gradingMode @default(REGULATION)`.
- A migração marca `LEGACY` toda oferta que já tenha ao menos uma nota. O corte é o momento do deploy.
  A oferta continua `LEGACY` mesmo que as notas sejam excluídas depois.
- `enum GradeType { AV1 AV2 R1 RF }`; `Grade.type GradeType?`; `Grade.attempt Int @default(1)`.
- `@@unique([enrollmentSubjectId, type, attempt])`. Notas antigas têm `type = null` e não são afetadas.

## Cálculo (único, na API)
Função pura em `src/grading/grade-summary.ts`, em centésimos inteiros, usada por todas as saídas.

Retorno: `{ av1, r1, av2, average, rf: [{attempt, value}], finalGrade, status }`.

| Modo | average | finalGrade | status |
|---|---|---|---|
| REGULATION sem AV1 ou AV2 | null | null | IN_PROGRESS ("Em andamento") |
| REGULATION completo | (max(AV1,R1) + AV2) / 2 | max(average, RFs) | APPROVED se >= 6,0, senão RECOVERY |
| LEGACY | ponderada de todas as notas (null se não houver) | null | null |

## Lançamento (API)
Em oferta `REGULATION`:
- `type` obrigatório; `name` = tipo; `period` nulo; `weight` 1; até duas casas decimais.
- Chave: aluno + tipo + `attempt`. Lote atualiza se já existir; lançamento individual repetido retorna 409.
- R1: exige AV1 <= 6,0; valor <= 9,0.
- RF: exige AV1, AV2 e média < 6,0. A aplicação N exige a N-1, e nenhuma RF anterior >= 6,0.
- Lote com algum aluno inelegível: rejeitado inteiro (400), listando os alunos.
- Correção (PATCH) continua com motivo e auditoria. Se a AV1 passar de 6,0 após uma R1, a R1 é mantida
  e vale a maior.

Em oferta `LEGACY`: igual a hoje; `type` é rejeitado (400).

Permissões (item 12), em criar, alterar, excluir e lote:
- usuário com papel TEACHER só opera nas próprias ofertas. No lançamento individual, quem também é
  ADMIN ou COORDINATOR não é restringido; o lote mantém a condição que já tinha;
- nota e matrícula-disciplina precisam ser da instituição do usuário;
- no lote, cada `enrollmentSubjectId` precisa pertencer à `classSubjectId` enviada.

## Respostas da API
- `grades/grade-book/:id`: `gradingMode` e `summary` por aluno.
- `grades/boletim/student/:id`: `gradingMode` e `summary` por disciplina. Do professor, só o nome
  (hoje expõe os dados pessoais ao aluno).
- `report-cards/students/:id`: `gradingMode` e `summary` por disciplina; notas com `type` e `attempt`.

## Telas (web)
- **Caderno de notas:** em `REGULATION`, tabela única (AV1, R1, AV2, Média, RF, Nota final, Situação);
  lote escolhe o tipo (e a aplicação, na RF) e desabilita inelegíveis. Em `LEGACY`, como hoje,
  mais a coluna "Média geral".
- **Notas do professor:** em `REGULATION`, lista de tipos no lugar de nome e período.
  Corrige o limite do campo de nota de 100 para 10.
- **Notas e painel do aluno:** média e situação vindas da API; sem cálculo no navegador.
- **Painel do aluno:** o botão que gera um segundo PDF de "boletim" (com cálculo próprio) passa a abrir
  o boletim anual oficial.

## Boletim em PDF
- Paisagem. Por período letivo, até duas tabelas:
  - regulamento: Disciplina, Professor, CH, AV1, R1, AV2, Média, RF, Nota final, Situação, Aulas, Faltas, Freq.;
  - antigas: colunas atuais mais **Média**, sem situação.
- RF com várias aplicações aparece como "4,0 / 6,5".
- Uma linha de assinatura ao final do documento, com "Diretor de Estudos", sem quebrar entre páginas.

## Implantação
1. Backup do banco (`mysqldump`) antes de atualizar a API.
2. Atualizar a API (a migração roda na subida do container) e publicar o web em seguida: com o web antigo,
   lançar nota em oferta sem notas retorna erro.

## Verificação
Testes unitários do cálculo (6,0; 5,995; R1 menor que AV1; várias RFs; sem AV2), das validações e das
permissões; migração em banco local com dados fictícios; testes e build do web; conferência visual do PDF.

## Fora do escopo
Classificar ou corrigir notas antigas, reprovação por frequência, configuração por instituição,
gravação de `finalGrade`/`status` no banco (calculados na leitura) e as demais falhas de permissão.
