package es.jonay.kb.shopsystem.model.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import es.jonay.kb.shopsystem.model.entities.CashMovement;

@Repository
public interface ICashMovementRepository extends JpaRepository<CashMovement, Long> {
    List<CashMovement> findBySessionIdOrderByIdAsc(Long sessionId);
}
