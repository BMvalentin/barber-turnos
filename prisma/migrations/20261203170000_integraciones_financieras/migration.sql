-- AlterTable
ALTER TABLE `turno` ADD COLUMN `elegibleComision` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `porcentajeAlCompletar` DECIMAL(5, 2) NULL;

-- AlterTable
ALTER TABLE `pago_empleado` ADD COLUMN `anuladoEn` DATETIME(3) NULL,
    ADD COLUMN `anuladoPor` VARCHAR(191) NULL,
    ADD COLUMN `motivoAnulacion` VARCHAR(500) NULL;

-- CreateTable
CREATE TABLE `configuracion_integracion_financiera` (
    `id` ENUM('COBROS_MOVIMIENTOS', 'PAGOS_MOVIMIENTOS', 'TURNOS_LIQUIDACIONES') NOT NULL,
    `activa` BOOLEAN NOT NULL DEFAULT false,
    `actorId` VARCHAR(191) NOT NULL,
    `modificadaEn` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `evento_financiero` (
    `id` VARCHAR(191) NOT NULL,
    `integracion` ENUM('COBROS_MOVIMIENTOS', 'PAGOS_MOVIMIENTOS', 'TURNOS_LIQUIDACIONES') NOT NULL,
    `referencia` VARCHAR(191) NOT NULL,
    `tipo` ENUM('INGRESO', 'EGRESO') NOT NULL,
    `categoriaId` VARCHAR(191) NOT NULL,
    `medioId` VARCHAR(191) NOT NULL,
    `importe` BIGINT NOT NULL,
    `comisionProveedor` BIGINT NULL,
    `fecha` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `descripcion` VARCHAR(200) NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `reversaDe` VARCHAR(191) NULL,
    `movimientoId` VARCHAR(191) NULL,
    `incorporadoPor` VARCHAR(191) NULL,
    `anuladoEn` DATETIME(3) NULL,

    UNIQUE INDEX `evento_financiero_movimientoId_key`(`movimientoId`),
    INDEX `evento_financiero_movimientoId_fecha_idx`(`movimientoId`, `fecha`),
    INDEX `evento_financiero_referencia_integracion_idx`(`referencia`, `integracion`),
    INDEX `evento_financiero_reversaDe_idx`(`reversaDe`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `comision_turno` (
    `id` VARCHAR(191) NOT NULL,
    `turnoId` VARCHAR(191) NOT NULL,
    `empleadoId` VARCHAR(191) NOT NULL,
    `concepto` VARCHAR(200) NOT NULL,
    `porcentaje` DECIMAL(5, 2) NOT NULL,
    `base` BIGINT NOT NULL,
    `importe` BIGINT NOT NULL,
    `fecha` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `liquidacionId` VARCHAR(191) NULL,
    `anuladaEn` DATETIME(3) NULL,

    INDEX `comision_turno_empleadoId_liquidacionId_fecha_idx`(`empleadoId`, `liquidacionId`, `fecha`),
    INDEX `comision_turno_turnoId_idx`(`turnoId`),
    INDEX `comision_turno_liquidacionId_idx`(`liquidacionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

