package es.jonay.kb.shopsystem.model.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import es.jonay.kb.shopsystem.model.entities.SiteSection;

@Repository
public interface ISiteSectionRepository extends JpaRepository<SiteSection, Long> {
    List<SiteSection> findAllByOrderByPositionAscIdAsc();

    List<SiteSection> findByVisibleTrueOrderByPositionAscIdAsc();

    @Query("SELECT COALESCE(MAX(s.position), 0) FROM SiteSection s")
    int maxPosition();

    /** Secciones (distintas de {@code exceptId}) que usan esta foto. */
    @Query(value = "SELECT COUNT(*) FROM site_sections WHERE id <> :exceptId "
            + "AND JSON_CONTAINS(images, JSON_OBJECT('name', :image))", nativeQuery = true)
    long countUsingImage(@Param("image") String image, @Param("exceptId") long exceptId);
}
