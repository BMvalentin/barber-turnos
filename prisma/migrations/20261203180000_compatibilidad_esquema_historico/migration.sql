-- Incorpora cambios históricos que pudieron haberse aplicado con db push.
-- Las columnas, tablas e índices existentes se conservan.

SET @ajuste_historico = IF(EXISTS (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'barbero' AND COLUMN_NAME = 'email')), 'ALTER TABLE `barbero` ADD COLUMN `email` VARCHAR(191) NULL', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;

SET @ajuste_historico = IF(EXISTS (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'excepcion_laboral' AND COLUMN_NAME = 'barberoId')), 'ALTER TABLE `excepcion_laboral` ADD COLUMN `barberoId` VARCHAR(191) NULL', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;

SET @ajuste_historico = IF(EXISTS (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'turno' AND COLUMN_NAME = 'estadoPago')), 'ALTER TABLE `turno` ADD COLUMN `estadoPago` ENUM(''PENDIENTE'',''SEÑADO'',''PAGADO'',''APROBADO'',''RECHAZADO'',''CANCELADO'',''EN_ACREDITACION'') NOT NULL DEFAULT ''PENDIENTE''', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;

SET @ajuste_historico = IF(EXISTS (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'turno' AND COLUMN_NAME = 'tipoPago')), 'ALTER TABLE `turno` ADD COLUMN `tipoPago` VARCHAR(10) NULL', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;

SET @ajuste_historico = IF(EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'servicio' AND COLUMN_NAME = 'descripcion' AND DATA_TYPE = 'varchar'), 'ALTER TABLE `servicio` MODIFY `descripcion` TEXT NULL', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;

-- Acepta ambas grafías antes de corregir las filas existentes.
SET @ajuste_historico = IF(EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dia_laboral' AND COLUMN_NAME = 'dia' AND COLUMN_TYPE LIKE '%Mieracoles%'), 'ALTER TABLE `dia_laboral` MODIFY `dia` ENUM(''Lunes'',''Martes'',''Miercoles'',''Jueves'',''Viernes'',''Sabado'',''Domingo'',''Mieracoles'') NOT NULL', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;

SET @ajuste_historico = IF(EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dia_laboral' AND COLUMN_NAME = 'dia' AND COLUMN_TYPE LIKE '%Mieracoles%'), 'UPDATE `dia_laboral` SET `dia` = ''Miercoles'' WHERE `dia` = ''Mieracoles''', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;

SET @ajuste_historico = IF(EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'dia_laboral' AND COLUMN_NAME = 'dia' AND COLUMN_TYPE LIKE '%Mieracoles%'), 'ALTER TABLE `dia_laboral` MODIFY `dia` ENUM(''Lunes'',''Martes'',''Miercoles'',''Jueves'',''Viernes'',''Sabado'',''Domingo'') NOT NULL', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;

CREATE TABLE IF NOT EXISTS `servicio_imagen` (
    `id` VARCHAR(191) NOT NULL,
    `servicioId` VARCHAR(191) NOT NULL,
    `url` VARCHAR(191) NOT NULL,
    `orden` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `servicio_imagen_servicioId_idx`(`servicioId`),
    UNIQUE INDEX `servicio_imagen_servicioId_orden_key`(`servicioId`, `orden`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `configuracion_mercadopago` (
    `id` VARCHAR(191) NOT NULL,
    `accessToken` TEXT NOT NULL,
    `refreshToken` TEXT NULL,
    `publicKey` VARCHAR(191) NULL,
    `mpUserId` VARCHAR(191) NULL,
    `scope` TEXT NULL,
    `liveMode` BOOLEAN NOT NULL DEFAULT true,
    `conectado` BOOLEAN NOT NULL DEFAULT true,
    `expiraEn` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `bloqueado` BOOLEAN NOT NULL DEFAULT true,
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @ajuste_historico = IF(EXISTS (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'excepcion_laboral' AND INDEX_NAME = 'excepcion_laboral_barberoId_idx')), 'CREATE INDEX `excepcion_laboral_barberoId_idx` ON `excepcion_laboral`(`barberoId`)', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;

SET @ajuste_historico = IF(EXISTS (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'turno' AND INDEX_NAME = 'turno_barberoId_horarioReservado_idx')), 'CREATE INDEX `turno_barberoId_horarioReservado_idx` ON `turno`(`barberoId`, `horarioReservado`)', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;

SET @ajuste_historico = IF(EXISTS (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'turno' AND INDEX_NAME = 'turno_estado_horarioReservado_idx')), 'CREATE INDEX `turno_estado_horarioReservado_idx` ON `turno`(`estado`, `horarioReservado`)', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;

SET @ajuste_historico = IF(EXISTS (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'turno' AND INDEX_NAME = 'turno_estado_estadoPago_createdAt_idx')), 'CREATE INDEX `turno_estado_estadoPago_createdAt_idx` ON `turno`(`estado`, `estadoPago`, `createdAt`)', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;

SET @ajuste_historico = IF(EXISTS (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'turno' AND INDEX_NAME = 'turno_horarioReservado_idx')), 'CREATE INDEX `turno_horarioReservado_idx` ON `turno`(`horarioReservado`)', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;

SET @ajuste_historico = IF(EXISTS (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'turno' AND INDEX_NAME = 'turno_userId_horarioReservado_idx')), 'CREATE INDEX `turno_userId_horarioReservado_idx` ON `turno`(`userId`, `horarioReservado`)', 'DO 0');
PREPARE ajuste_historico FROM @ajuste_historico;
EXECUTE ajuste_historico;
DEALLOCATE PREPARE ajuste_historico;
