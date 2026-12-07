CREATE TABLE `ajustes_notificaciones_turnos` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `desactivadas` JSON NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `modificadaEn` DATETIME(3) NOT NULL,
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
