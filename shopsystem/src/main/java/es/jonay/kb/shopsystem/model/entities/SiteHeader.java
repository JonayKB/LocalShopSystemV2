package es.jonay.kb.shopsystem.model.entities;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Textos y foto de la cabecera de la portada. Hay una sola fila. */
@Entity
@Table(name = "site_header")
public class SiteHeader {

    public static final long ID = 1L;

    @Id
    private Long id = ID;

    @Column(nullable = false, length = 400)
    private String subtitle;

    @Column(nullable = false, length = 160)
    private String location;

    @Column(name = "sections_title", nullable = false, length = 120)
    private String sectionsTitle;

    private String image;

    public Long getId() {
        return id;
    }

    public String getSubtitle() {
        return subtitle;
    }

    public void setSubtitle(String subtitle) {
        this.subtitle = subtitle;
    }

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = location;
    }

    public String getSectionsTitle() {
        return sectionsTitle;
    }

    public void setSectionsTitle(String sectionsTitle) {
        this.sectionsTitle = sectionsTitle;
    }

    public String getImage() {
        return image;
    }

    public void setImage(String image) {
        this.image = image;
    }
}
