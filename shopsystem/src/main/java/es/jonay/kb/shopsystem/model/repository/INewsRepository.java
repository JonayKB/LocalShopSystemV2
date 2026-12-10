package es.jonay.kb.shopsystem.model.repository;

import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import es.jonay.kb.shopsystem.model.entities.News;

@Repository
public interface INewsRepository extends JpaRepository<News, Long> {
    List<News> findAllByOrderByPositionAscCreatedAtDesc();

    List<News> findByPublishedTrueOrderByPositionAscCreatedAtDesc(Pageable pageable);

    @Query("SELECT COALESCE(MIN(n.position), 1) FROM News n")
    int minPosition();

    boolean existsByImage(String image);

    boolean existsByImageAndIdNot(String image, Long id);
}
