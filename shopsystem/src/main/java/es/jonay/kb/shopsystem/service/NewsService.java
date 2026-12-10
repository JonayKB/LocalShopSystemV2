package es.jonay.kb.shopsystem.service;

import java.time.Instant;
import java.util.List;
import java.util.NoSuchElementException;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import es.jonay.kb.shopsystem.api.dto.NewsDto;
import es.jonay.kb.shopsystem.model.entities.News;
import es.jonay.kb.shopsystem.model.repository.INewsRepository;

@Service
public class NewsService {
    static final int MAX_TITLE = 160;
    static final int MAX_BODY = 5000;
    /** Noticias que se muestran como máximo en la web pública. */
    static final int PUBLIC_LIMIT = 12;

    private final INewsRepository newsRepository;
    private final ImageUsageGuard imageUsageGuard;

    public NewsService(INewsRepository newsRepository, ImageUsageGuard imageUsageGuard) {
        this.newsRepository = newsRepository;
        this.imageUsageGuard = imageUsageGuard;
    }

    @Transactional(readOnly = true)
    public List<NewsDto> findAll() {
        return newsRepository.findAllByOrderByCreatedAtDesc().stream().map(NewsDto::of).toList();
    }

    @Transactional(readOnly = true)
    public List<NewsDto> findPublished() {
        return newsRepository.findByPublishedTrueOrderByCreatedAtDesc(PageRequest.of(0, PUBLIC_LIMIT)).stream()
                .map(NewsDto::of).toList();
    }

    /** Crea (sin id) o edita una noticia. */
    @Transactional
    public NewsDto save(NewsDto dto) {
        String title = dto.title() == null ? "" : dto.title().trim();
        String body = dto.body() == null ? "" : dto.body().trim();
        if (title.isEmpty()) {
            throw new IllegalArgumentException("El título es obligatorio");
        }
        if (title.length() > MAX_TITLE) {
            throw new IllegalArgumentException("El título no puede superar " + MAX_TITLE + " caracteres");
        }
        if (body.isEmpty()) {
            throw new IllegalArgumentException("El texto de la noticia es obligatorio");
        }
        if (body.length() > MAX_BODY) {
            throw new IllegalArgumentException("El texto no puede superar " + MAX_BODY + " caracteres");
        }
        String image = dto.image() == null || dto.image().isBlank() ? null : dto.image().trim();

        News news;
        if (dto.id() == null) {
            news = new News();
            news.setCreatedAt(Instant.now());
        } else {
            news = newsRepository.findById(dto.id())
                    .orElseThrow(() -> new NoSuchElementException("Noticia no encontrada: " + dto.id()));
        }
        imageUsageGuard.checkForNews(news.getId(), news.getImage(), image);
        news.setTitle(title);
        news.setBody(body);
        news.setImage(image);
        news.setPublished(dto.published() == null || dto.published());
        news.setUpdatedAt(Instant.now());
        return NewsDto.of(newsRepository.save(news));
    }

    @Transactional
    public void deleteById(Long id) {
        if (!newsRepository.existsById(id)) {
            throw new NoSuchElementException("Noticia no encontrada: " + id);
        }
        newsRepository.deleteById(id);
    }
}
