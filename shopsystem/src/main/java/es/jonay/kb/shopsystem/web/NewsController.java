package es.jonay.kb.shopsystem.web;

import java.util.List;
import java.util.concurrent.TimeUnit;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import es.jonay.kb.shopsystem.api.dto.NewsDto;
import es.jonay.kb.shopsystem.service.NewsService;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/news")
@Tag(name = "NEWS", description = "Noticias de la web pública")
public class NewsController {
    private final NewsService newsService;

    public NewsController(NewsService newsService) {
        this.newsService = newsService;
    }

    /** Público: noticias publicadas, de la más reciente a la más antigua. */
    @GetMapping("/public")
    public ResponseEntity<List<NewsDto>> published() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(60, TimeUnit.SECONDS).cachePublic())
                .body(newsService.findPublished());
    }

    /** Panel: todas, incluidas las ocultas. */
    @GetMapping("/")
    public List<NewsDto> getAll() {
        return newsService.findAll();
    }

    @PostMapping("/")
    public NewsDto save(@RequestBody NewsDto news) {
        return newsService.save(news);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteById(@PathVariable("id") Long id) {
        newsService.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
