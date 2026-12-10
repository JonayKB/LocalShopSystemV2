package es.jonay.kb.shopsystem.web;

import java.util.List;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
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

    /**
     * Público: noticias publicadas en el orden del panel. Sin caché: la web las vuelve a pedir
     * cada poco y al volver a la pestaña, y un cambio en el panel debe verse enseguida.
     */
    @GetMapping("/public")
    public ResponseEntity<List<NewsDto>> published() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(newsService.findPublished());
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

    /** Orden nuevo: ids de todas las noticias, de la primera a la última. */
    @PutMapping("/order")
    public List<NewsDto> reorder(@RequestBody List<Long> ids) {
        return newsService.reorder(ids);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteById(@PathVariable("id") Long id) {
        newsService.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
