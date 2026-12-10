package es.jonay.kb.shopsystem.api.dto;

import java.time.Instant;

import es.jonay.kb.shopsystem.model.entities.News;

/** Noticia tal como la ven el panel y la web pública. */
public record NewsDto(Long id, String title, String body, String image, Boolean published, Instant createdAt,
        Instant updatedAt) {

    public static NewsDto of(News n) {
        return new NewsDto(n.getId(), n.getTitle(), n.getBody(), n.getImage(), n.isPublished(), n.getCreatedAt(),
                n.getUpdatedAt());
    }
}
