-- AlterTable
ALTER TABLE `class_subjects` ADD COLUMN `gradingMode` ENUM('LEGACY', 'REGULATION') NOT NULL DEFAULT 'REGULATION';

-- Ofertas que já possuem nota seguem no modelo antigo; nenhuma nota é alterada.
UPDATE `class_subjects` SET `gradingMode` = 'LEGACY'
WHERE `id` IN (
    SELECT `es`.`classSubjectId`
    FROM `enrollment_subjects` `es`
    INNER JOIN `grades` `g` ON `g`.`enrollmentSubjectId` = `es`.`id`
);

-- AlterTable
ALTER TABLE `grades` ADD COLUMN `type` ENUM('AV1', 'AV2', 'R1', 'RF') NULL,
    ADD COLUMN `attempt` INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE UNIQUE INDEX `grades_enrollmentSubjectId_type_attempt_key` ON `grades`(`enrollmentSubjectId`, `type`, `attempt`);
