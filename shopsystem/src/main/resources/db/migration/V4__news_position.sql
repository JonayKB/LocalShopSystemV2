-- Orden manual de las noticias (se arrastran en el panel). Menor = antes.
ALTER TABLE `news` ADD COLUMN `position` int NOT NULL DEFAULT 0;

-- Las que ya existan conservan el orden que tenían: la más reciente primero.
UPDATE `news` n
  JOIN (SELECT `id`, ROW_NUMBER() OVER (ORDER BY `created_at` DESC, `id` DESC) AS rn FROM `news`) r
    ON r.`id` = n.`id`
   SET n.`position` = r.rn;

ALTER TABLE `news` DROP INDEX `idx_news_published_created`,
  ADD KEY `idx_news_published_position` (`published`, `position`);
