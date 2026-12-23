package es.jonay.kb.shopsystem.api.dto;

import java.util.List;

import es.jonay.kb.shopsystem.model.entities.SiteHeader;
import es.jonay.kb.shopsystem.model.entities.SiteSection;

/** Portada de la web pública, tal como la ven el panel y los visitantes. */
public final class SiteDtos {

    private SiteDtos() {
    }

    public record Page(Header header, List<Section> sections) {
    }

    public record Header(String subtitle, String location, String sectionsTitle, String image) {
        public static Header of(SiteHeader h) {
            return new Header(h.getSubtitle(), h.getLocation(), h.getSectionsTitle(), h.getImage());
        }
    }

    public record Section(Long id, String title, String tag, String icon, List<SiteSection.Line> lines, String note,
            List<SiteSection.Image> images, Boolean visible) {
        public static Section of(SiteSection s) {
            return new Section(s.getId(), s.getTitle(), s.getTag(), s.getIcon(), s.getContent(), s.getNote(),
                    s.getImages(), s.isVisible());
        }
    }
}
