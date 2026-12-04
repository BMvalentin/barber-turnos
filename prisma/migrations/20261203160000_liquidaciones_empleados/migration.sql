-- CreateTable
CREATE TABLE `condiciones_pago_empleado` (
    `empleadoId` VARCHAR(191) NOT NULL,
    `modalidad` ENUM('MANUAL', 'FIJA', 'MIXTA') NOT NULL DEFAULT 'MANUAL',
    `fijo` BIGINT NOT NULL DEFAULT 0,
    `variable` BIGINT NOT NULL DEFAULT 0,
    `bono` BIGINT NOT NULL DEFAULT 0,
    `actorId` VARCHAR(191) NOT NULL,
    `actualizadaEn` DATETIME(3) NOT NULL,

    PRIMARY KEY (`empleadoId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `liquidacion_empleado` (
    `id` VARCHAR(191) NOT NULL,
    `clave` VARCHAR(191) NOT NULL,
    `empleadoId` VARCHAR(191) NOT NULL,
    `desde` DATE NOT NULL,
    `hasta` DATE NOT NULL,
    `periodoVigente` VARCHAR(21) NULL,
    `concepto` VARCHAR(200) NOT NULL,
    `modalidad` ENUM('MANUAL', 'FIJA', 'MIXTA') NOT NULL DEFAULT 'MANUAL',
    `fijo` BIGINT NOT NULL,
    `variable` BIGINT NOT NULL,
    `bono` BIGINT NOT NULL,
    `comision` BIGINT NOT NULL,
    `porcentaje` DECIMAL(5, 2) NOT NULL,
    `ajuste` BIGINT NOT NULL,
    `total` BIGINT NOT NULL,
    `aplicado` BIGINT NOT NULL DEFAULT 0,
    `pagado` BIGINT NOT NULL DEFAULT 0,
    `estado` ENUM('PENDIENTE', 'PARCIAL', 'PAGADA', 'ANULADA') NOT NULL DEFAULT 'PENDIENTE',
    `actorId` VARCHAR(191) NOT NULL,
    `emitidaEn` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `anuladaEn` DATETIME(3) NULL,
    `anuladaPor` VARCHAR(191) NULL,
    `motivoAnulacion` VARCHAR(500) NULL,

    UNIQUE INDEX `liquidacion_empleado_clave_key`(`clave`),
    INDEX `liquidacion_empleado_empleadoId_emitidaEn_idx`(`empleadoId`, `emitidaEn`),
    INDEX `liquidacion_empleado_estado_emitidaEn_idx`(`estado`, `emitidaEn`),
    UNIQUE INDEX `liquidacion_empleado_empleadoId_periodoVigente_key`(`empleadoId`, `periodoVigente`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pago_empleado` (
    `id` VARCHAR(191) NOT NULL,
    `clave` VARCHAR(191) NOT NULL,
    `empleadoId` VARCHAR(191) NOT NULL,
    `liquidacionId` VARCHAR(191) NULL,
    `aplicadoAId` VARCHAR(191) NULL,
    `medioId` VARCHAR(191) NOT NULL,
    `importe` BIGINT NOT NULL,
    `fecha` DATETIME(3) NOT NULL,
    `observaciones` VARCHAR(500) NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `creadoEn` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `aplicadoEn` DATETIME(3) NULL,
    `aplicadoPor` VARCHAR(191) NULL,

    UNIQUE INDEX `pago_empleado_clave_key`(`clave`),
    INDEX `pago_empleado_empleadoId_fecha_idx`(`empleadoId`, `fecha`),
    INDEX `pago_empleado_liquidacionId_idx`(`liquidacionId`),
    INDEX `pago_empleado_aplicadoAId_idx`(`aplicadoAId`),
    INDEX `pago_empleado_medioId_idx`(`medioId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

