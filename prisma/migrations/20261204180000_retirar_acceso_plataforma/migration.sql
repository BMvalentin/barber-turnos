-- Ampliar el ENUM al final para conservar los ordinales en TiDB.
ALTER TABLE `user`
    MODIFY `role` ENUM('USER', 'ADMIN', 'EMPLEADO', 'DESARROLLADOR', 'CUENTA_RETIRADA') NOT NULL DEFAULT 'USER';

-- Conservar usuarios, referencias y auditorías históricas sin conceder permisos comerciales.
UPDATE `user` SET `role` = 'CUENTA_RETIRADA' WHERE `role` = 'DESARROLLADOR';

-- Una antigua cuenta de plataforma puede conservar un perfil de barbero de cuando era comercial.
UPDATE `barbero` AS b
    INNER JOIN `user` AS u ON u.`id` = b.`usuarioId`
    SET b.`estado` = FALSE
    WHERE u.`role` = 'CUENTA_RETIRADA' AND b.`estado` = TRUE;
