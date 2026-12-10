package es.jonay.kb.shopsystem.model.repository;

import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import es.jonay.kb.shopsystem.model.entities.News;

@Repository
public interface INewsRepository extends JpaRepository<News, Long> {
    List<News> findAllByOrderByCreatedAtDesc();

    List<News> findByPublishedTrueOrderByCreatedAtDesc(Pageable pageable);

    boolean existsByImage(String image);

    boolean existsByImageAndIdNot(String image, Long id);
}
