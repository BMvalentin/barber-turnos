-- CreateTable
CREATE TABLE `categoria_movimiento` (
    `id` VARCHAR(191) NOT NULL,
    `nombre` VARCHAR(100) NOT NULL,
    `tipo` ENUM('INGRESO', 'EGRESO') NOT NULL,
    `activa` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `categoria_movimiento_tipo_nombre_key`(`tipo`, `nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `medio_financiero` (
    `id` VARCHAR(191) NOT NULL,
    `nombre` VARCHAR(100) NOT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `medio_financiero_nombre_key`(`nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `movimiento` (
    `id` VARCHAR(191) NOT NULL,
    `clave` VARCHAR(191) NOT NULL,
    `tipo` ENUM('INGRESO', 'EGRESO') NOT NULL,
    `centavos` BIGINT NOT NULL,
    `moneda` CHAR(3) NOT NULL,
    `categoriaId` VARCHAR(191) NOT NULL,
    `medioId` VARCHAR(191) NOT NULL,
    `fecha` DATETIME(3) NOT NULL,
    `descripcion` VARCHAR(200) NOT NULL,
    `observaciones` VARCHAR(500) NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `origen` ENUM('MANUAL', 'TURNO', 'LIQUIDACION') NOT NULL,
    `referencia` VARCHAR(191) NULL,
    `creadoEn` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `anuladoEn` DATETIME(3) NULL,
    `anuladoPor` VARCHAR(191) NULL,
    `motivoAnulacion` VARCHAR(500) NULL,

    UNIQUE INDEX `movimiento_clave_key`(`clave`),
    INDEX `movimiento_fecha_id_idx`(`fecha`, `id`),
    INDEX `movimiento_anuladoEn_fecha_idx`(`anuladoEn`, `fecha`),
    INDEX `movimiento_categoriaId_fecha_idx`(`categoriaId`, `fecha`),
    INDEX `movimiento_medioId_fecha_idx`(`medioId`, `fecha`),
    INDEX `movimiento_actorId_fecha_idx`(`actorId`, `fecha`),
    INDEX `movimiento_origen_referencia_idx`(`origen`, `referencia`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO categoria_movimiento (id, nombre, tipo) VALUES
  ('ingreso-servicios','Servicios','INGRESO'), ('ingreso-productos','Venta de productos','INGRESO'),
  ('ingreso-varios','Ingresos varios','INGRESO'), ('ingreso-aportes','Aportes de dinero','INGRESO'),
  ('egreso-alquiler','Alquiler','EGRESO'), ('egreso-insumos','Insumos','EGRESO'),
  ('egreso-local','Servicios del local','EGRESO'), ('egreso-productos','Compra de productos','EGRESO'),
  ('egreso-mantenimiento','Mantenimiento','EGRESO'), ('egreso-sueldos','Sueldos','EGRESO'),
  ('egreso-comisiones','Comisiones','EGRESO'), ('egreso-adelantos','Adelantos','EGRESO'), ('egreso-varios','Otros gastos','EGRESO');
INSERT INTO medio_financiero (id, nombre) VALUES
  ('efectivo','Efectivo'), ('transferencia','Transferencia bancaria'), ('mercado-pago','Mercado Pago'),
  ('debito','Tarjeta de débito'), ('credito','Tarjeta de crédito'), ('otro','Otro medio');
