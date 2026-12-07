ALTER TABLE `user`
    MODIFY `role` ENUM('USER', 'ADMIN', 'EMPLEADO', 'DESARROLLADOR') NOT NULL DEFAULT 'USER',
    ADD COLUMN `versionAccesoPlataforma` CHAR(36) NULL;

CREATE TABLE `auditoria_acceso_plataforma` (
    `id` VARCHAR(191) NOT NULL,
    `usuarioId` VARCHAR(191) NOT NULL,
    `operador` VARCHAR(191) NOT NULL,
    `accion` ENUM('ALTA', 'REACTIVACION', 'REVOCACION') NOT NULL,
    `fecha` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `auditoria_acceso_plataforma_usuarioId_fecha_idx` (`usuarioId`, `fecha`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
