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

import es.jonay.kb.shopsystem.api.dto.SiteDtos;
import es.jonay.kb.shopsystem.service.SiteService;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/site")
@Tag(name = "SITE", description = "Portada de la web pública")
public class SiteController {
    private final SiteService site;

    public SiteController(SiteService site) {
        this.site = site;
    }

    /** Público: cabecera y secciones visibles. Sin caché, para que los cambios se vean enseguida. */
    @GetMapping("/public")
    public ResponseEntity<SiteDtos.Page> published() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(site.page(true));
    }

    /** Panel: también las secciones ocultas. */
    @GetMapping("/")
    public SiteDtos.Page getAll() {
        return site.page(false);
    }

    @PutMapping("/header")
    public SiteDtos.Header saveHeader(@RequestBody SiteDtos.Header header) {
        return site.saveHeader(header);
    }

    @PostMapping("/sections")
    public SiteDtos.Section saveSection(@RequestBody SiteDtos.Section section) {
        return site.saveSection(section);
    }

    /** Orden nuevo: ids de todas las secciones, de la primera a la última. */
    @PutMapping("/sections/order")
    public List<SiteDtos.Section> reorder(@RequestBody List<Long> ids) {
        return site.reorder(ids);
    }

    @DeleteMapping("/sections/{id}")
    public ResponseEntity<Void> deleteSection(@PathVariable("id") Long id) {
        site.deleteSection(id);
        return ResponseEntity.noContent().build();
    }
}
