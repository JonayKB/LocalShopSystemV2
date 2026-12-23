package es.jonay.kb.shopsystem.service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import es.jonay.kb.shopsystem.api.dto.SiteDtos;
import es.jonay.kb.shopsystem.model.entities.SiteHeader;
import es.jonay.kb.shopsystem.model.entities.SiteSection;
import es.jonay.kb.shopsystem.model.repository.ISiteHeaderRepository;
import es.jonay.kb.shopsystem.model.repository.ISiteSectionRepository;

/** Contenido editable de la portada: cabecera y secciones. */
@Service
public class SiteService {

    static final int MAX_LINES = 20;
    static final int MAX_LINE = 500;
    static final int MAX_IMAGES = 12;
    private static final Set<String> STYLES = Set.of("NORMAL", "HIGHLIGHT", "SUB");
    private static final Pattern ICON = Pattern.compile("[a-z0-9-]{1,40}");
    /** Nada de javascript: ni data: en una página pública. */
    private static final Pattern LINK = Pattern.compile("(https?://|mailto:|tel:)\\S+", Pattern.CASE_INSENSITIVE);

    private final ISiteSectionRepository sections;
    private final ISiteHeaderRepository headers;
    private final ImageUsageGuard imageUsageGuard;

    public SiteService(ISiteSectionRepository sections, ISiteHeaderRepository headers, ImageUsageGuard imageUsageGuard) {
        this.sections = sections;
        this.headers = headers;
        this.imageUsageGuard = imageUsageGuard;
    }

    @Transactional(readOnly = true)
    public SiteDtos.Page page(boolean onlyVisible) {
        List<SiteSection> list = onlyVisible ? sections.findByVisibleTrueOrderByPositionAscIdAsc()
                : sections.findAllByOrderByPositionAscIdAsc();
        return new SiteDtos.Page(headers.findById(SiteHeader.ID).map(SiteDtos.Header::of).orElse(null),
                list.stream().map(SiteDtos.Section::of).toList());
    }

    @Transactional
    public SiteDtos.Header saveHeader(SiteDtos.Header dto) {
        SiteHeader h = headers.findById(SiteHeader.ID).orElseGet(SiteHeader::new);
        String image = blankToNull(dto.image());
        imageUsageGuard.checkForSite(0L, h.getImage() == null ? Set.of() : Set.of(h.getImage()), image);
        h.setSubtitle(required(dto.subtitle(), 400, "El texto de la cabecera"));
        h.setLocation(required(dto.location(), 160, "La dirección"));
        h.setSectionsTitle(required(dto.sectionsTitle(), 120, "El título de las secciones"));
        h.setImage(image);
        return SiteDtos.Header.of(headers.save(h));
    }

    /** Crea (sin id) o edita una sección. Las nuevas van al final. */
    @Transactional
    public SiteDtos.Section saveSection(SiteDtos.Section dto) {
        String title = required(dto.title(), 120, "El título");
        String tag = optional(dto.tag(), 60, "La etiqueta");
        String note = optional(dto.note(), 500, "La nota");
        String icon = blankToNull(dto.icon());
        if (icon == null || !ICON.matcher(icon).matches()) {
            throw new IllegalArgumentException("Elige un icono");
        }
        List<SiteSection.Line> lines = lines(dto.lines());
        List<SiteSection.Image> images = images(dto.images());

        SiteSection s;
        if (dto.id() == null) {
            s = new SiteSection();
            s.setPosition(sections.maxPosition() + 1);
        } else {
            s = sections.findById(dto.id())
                    .orElseThrow(() -> new NoSuchElementException("Sección no encontrada: " + dto.id()));
        }
        Set<String> current = new HashSet<>();
        s.getImages().forEach(i -> current.add(i.name()));
        for (SiteSection.Image i : images) {
            imageUsageGuard.checkForSite(s.getId() == null ? 0L : s.getId(), current, i.name());
        }
        s.setTitle(title);
        s.setTag(tag);
        s.setIcon(icon);
        s.setNote(note);
        s.setContent(lines);
        s.setImages(images);
        s.setVisible(dto.visible() == null || dto.visible());
        s.setUpdatedAt(Instant.now());
        return SiteDtos.Section.of(sections.save(s));
    }

    private static List<SiteSection.Line> lines(List<SiteSection.Line> raw) {
        List<SiteSection.Line> out = new ArrayList<>();
        for (SiteSection.Line l : raw == null ? List.<SiteSection.Line>of() : raw) {
            String text = l == null ? null : optional(l.text(), MAX_LINE, "Cada línea");
            if (text == null) {
                continue; // línea en blanco: se ignora
            }
            String style = l.style() == null ? "NORMAL" : l.style();
            if (!STYLES.contains(style)) {
                throw new IllegalArgumentException("Estilo de línea no válido: " + style);
            }
            out.add(new SiteSection.Line(text, style, link(l.link())));
        }
        if (out.size() > MAX_LINES) {
            throw new IllegalArgumentException("Una sección admite como máximo " + MAX_LINES + " líneas");
        }
        return out;
    }

    private static String link(String raw) {
        String link = optional(raw, 500, "El enlace");
        if (link != null && !LINK.matcher(link).matches()) {
            throw new IllegalArgumentException("El enlace debe empezar por https://, mailto: o tel:");
        }
        return link;
    }

    private static List<SiteSection.Image> images(List<SiteSection.Image> raw) {
        List<SiteSection.Image> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (SiteSection.Image i : raw == null ? List.<SiteSection.Image>of() : raw) {
            String name = i == null ? null : optional(i.name(), 255, "El nombre de la imagen");
            if (name != null && seen.add(name)) {
                out.add(new SiteSection.Image(name, optional(i.caption(), 160, "El pie de foto"), link(i.link())));
            }
        }
        if (out.size() > MAX_IMAGES) {
            throw new IllegalArgumentException("Una sección admite como máximo " + MAX_IMAGES + " fotos");
        }
        return out;
    }

    /** Orden arrastrado en el panel: todas las secciones, de la primera a la última. */
    @Transactional
    public List<SiteDtos.Section> reorder(List<Long> ids) {
        if (ids == null) {
            throw new IllegalArgumentException("Falta el orden de las secciones");
        }
        Map<Long, SiteSection> byId = new HashMap<>();
        sections.findAll().forEach(s -> byId.put(s.getId(), s));
        if (ids.size() != byId.size() || !new HashSet<>(ids).equals(byId.keySet())) {
            throw new IllegalArgumentException(
                    "El orden no coincide con las secciones actuales. Recarga la página e inténtalo de nuevo.");
        }
        for (int i = 0; i < ids.size(); i++) {
            byId.get(ids.get(i)).setPosition(i + 1);
        }
        sections.saveAll(byId.values());
        return sections.findAllByOrderByPositionAscIdAsc().stream().map(SiteDtos.Section::of).toList();
    }

    @Transactional
    public void deleteSection(Long id) {
        if (!sections.existsById(id)) {
            throw new NoSuchElementException("Sección no encontrada: " + id);
        }
        sections.deleteById(id);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static String optional(String s, int max, String what) {
        String t = blankToNull(s);
        if (t != null && t.length() > max) {
            throw new IllegalArgumentException(what + " no puede superar " + max + " caracteres");
        }
        return t;
    }

    private static String required(String s, int max, String what) {
        String t = optional(s, max, what);
        if (t == null) {
            throw new IllegalArgumentException(what + " no puede quedar en blanco");
        }
        return t;
    }
}
