package es.jonay.kb.shopsystem.model.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import es.jonay.kb.shopsystem.model.entities.SiteHeader;

@Repository
public interface ISiteHeaderRepository extends JpaRepository<SiteHeader, Long> {
    boolean existsByImage(String image);
}
