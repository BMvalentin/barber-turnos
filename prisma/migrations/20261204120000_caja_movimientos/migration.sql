CREATE TABLE `caja` (
    `id` VARCHAR(191) NOT NULL,
    `abierta` BOOLEAN NULL,
    `saldoInicial` BIGINT NOT NULL,
    `abiertaEn` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `abiertaPor` VARCHAR(191) NOT NULL,
    `cerradaEn` DATETIME(3) NULL,
    `cerradaPor` VARCHAR(191) NULL,
    `saldosCierre` JSON NULL,

    UNIQUE INDEX `caja_abierta_key`(`abierta`),
    INDEX `caja_cerradaEn_id_idx`(`cerradaEn`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `medio_financiero` ADD COLUMN `esEfectivo` BOOLEAN NOT NULL DEFAULT false;
UPDATE `medio_financiero` SET `esEfectivo` = TRUE WHERE `id` = 'efectivo';

-- Los movimientos anteriores conservan su historial y quedan fuera de las cajas nuevas.
ALTER TABLE `movimiento` ADD COLUMN `cajaId` VARCHAR(191) NULL,
    ADD COLUMN `enEfectivo` BOOLEAN NULL;
CREATE INDEX `movimiento_cajaId_anuladoEn_idx` ON `movimiento`(`cajaId`, `anuladoEn`);
