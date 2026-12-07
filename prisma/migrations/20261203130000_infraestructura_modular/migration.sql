CREATE TABLE `configuracion_modulos` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `estados` JSON NOT NULL,
    `revision` INTEGER NOT NULL DEFAULT 1,
    `modificadaEn` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actorId` VARCHAR(191) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `auditoria_configuracion_modulos` (
    `revision` INTEGER NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `fecha` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `motivo` VARCHAR(500) NOT NULL,
    `cambios` JSON NOT NULL,

    PRIMARY KEY (`revision`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Estado inicial de las capacidades existentes. Los ajustes de cada canal se conservan.
INSERT INTO `configuracion_modulos` (`id`, `estados`)
VALUES (1, '{"AGENDA_INTERNA":true,"RESERVAS_ONLINE":true,"COBROS_ONLINE":true,"NOTIFICACIONES_TURNOS":true,"MOVIMIENTOS":false,"LIQUIDACIONES_EMPLEADOS":false}')
ON DUPLICATE KEY UPDATE `id` = `id`;
