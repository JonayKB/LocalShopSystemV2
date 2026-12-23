package es.jonay.kb.shopsystem.model.entities;

import java.time.Instant;
import java.util.List;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Sección de la portada de la web pública («Novedades y secciones»). */
@Entity
@Table(name = "site_sections")
public class SiteSection {

    /** style: NORMAL, HIGHLIGHT (destacada) o SUB (secundaria). link: opcional (https, mailto o tel). */
    public record Line(String text, String style, String link) {
    }

    /** Foto subida desde el panel, con pie y enlace opcionales. Sin enlace, pulsarla no hace nada. */
    public record Image(String name, String caption, String link) {
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(length = 60)
    private String tag;

    @Column(nullable = false, length = 40)
    private String icon;

    @Convert(converter = SiteJson.Lines.class)
    @Column(nullable = false, columnDefinition = "text")
    private List<Line> content = List.of();

    @Column(length = 500)
    private String note;

    @Convert(converter = SiteJson.Images.class)
    @Column(nullable = false, columnDefinition = "text")
    private List<Image> images = List.of();

    @Column(nullable = false)
    private boolean visible = true;

    /** Orden manual: menor = antes. */
    @Column(nullable = false)
    private int position;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public Long getId() {
        return id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getTag() {
        return tag;
    }

    public void setTag(String tag) {
        this.tag = tag;
    }

    public String getIcon() {
        return icon;
    }

    public void setIcon(String icon) {
        this.icon = icon;
    }

    public List<Line> getContent() {
        return content;
    }

    public void setContent(List<Line> content) {
        this.content = content;
    }

    public String getNote() {
        return note;
    }

    public void setNote(String note) {
        this.note = note;
    }

    public List<Image> getImages() {
        return images;
    }

    public void setImages(List<Image> images) {
        this.images = images;
    }

    public boolean isVisible() {
        return visible;
    }

    public void setVisible(boolean visible) {
        this.visible = visible;
    }

    public int getPosition() {
        return position;
    }

    public void setPosition(int position) {
        this.position = position;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}
